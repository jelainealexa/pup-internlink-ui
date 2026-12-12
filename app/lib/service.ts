import {
  Account,
  AppError,
  Attachment,
  Mutation,
  AccessCommand,
  Database,
  DataStore,
  InternLinkService,
  Session,
} from "./domain";
import { applyCommand, scopedDatabase } from "./commands";
import { createSeed, DEMO_PASSWORD, passwordVerifier } from "./seed";
import { get } from "./rules";
import { IndexedDbStore } from "./storage";
import { commandFingerprint } from "./fingerprint";
import { applyAccess, passwordPolicy } from "./updates";

export const SESSION_KEY = "pup-internlink-demo-session-v1";
export interface SessionStorage {
  get(): Session | null;
  set(session: Session | null): void;
}
export class BrowserSessionStorage implements SessionStorage {
  get() {
    try {
      const data = localStorage.getItem(SESSION_KEY);
      if (!data) return null;
      const value = JSON.parse(data);
      if (
        !value ||
        typeof value !== "object" ||
        typeof value.accountId !== "string" ||
        typeof value.expiresAt !== "number" ||
        !Number.isFinite(value.expiresAt)
      ) {
        this.set(null);
        return null;
      }
      return value as Session;
    } catch (error) {
      if (error instanceof SyntaxError) {
        this.set(null);
        return null;
      }
      throw new AppError(
        "STORAGE_UNAVAILABLE",
        "The local demonstration session cannot be read. Enable browser storage or use the explicit recovery reset.",
      );
    }
  }
  set(value: Session | null) {
    try {
      if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value));
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      throw new AppError(
        "STORAGE_UNAVAILABLE",
        "The demonstration session could not be saved or cleared.",
      );
    }
  }
}
export class DemoService implements InternLinkService {
  readonly mode = "demo" as const;
  private listeners = new Set<() => void>();
  private channel?: BroadcastChannel;
  constructor(
    private store: DataStore,
    private sessions: SessionStorage,
    private clock = () => new Date(),
    private makeId = () => crypto.randomUUID(),
  ) {}
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    if (
      !this.channel &&
      typeof window !== "undefined" &&
      typeof BroadcastChannel !== "undefined"
    ) {
      this.channel = new BroadcastChannel("pup-internlink-demo-updates-v1");
      this.channel.onmessage = () => this.listeners.forEach((fn) => fn());
    }
    const storage = (event: StorageEvent) => {
      if (event.key === SESSION_KEY) listener();
    };
    if (typeof window !== "undefined")
      window.addEventListener("storage", storage);
    return () => {
      this.listeners.delete(listener);
      if (typeof window !== "undefined")
        window.removeEventListener("storage", storage);
      if (!this.listeners.size) {
        this.channel?.close();
        this.channel = undefined;
      }
    };
  }
  private notify() {
    this.listeners.forEach((fn) => fn());
    this.channel?.postMessage("changed");
  }
  async signIn(email: string, password: string): Promise<Account> {
    if (!email.trim() || !password)
      throw new AppError("VALIDATION", "Email and password are required.");
    const db = await this.store.read();
    const account = db.accounts.find(
      (a) => a.email.toLowerCase() === email.trim().toLowerCase(),
    );
    if (account?.activationState === "Pending Activation")
      throw new AppError(
        "FORBIDDEN",
        "This pre-registered account is pending activation. Use its demonstration invitation.",
      );
    if (!account || account.verifier !== (await passwordVerifier(password)))
      throw new AppError(
        "UNAUTHENTICATED",
        "Invalid demonstration email or password.",
      );
    if (!account.active)
      throw new AppError(
        "FORBIDDEN",
        "This demonstration account is inactive.",
      );
    this.sessions.set({
      accountId: account.id,
      expiresAt: this.clock().getTime() + 8 * 3600000,
      credentialVersion: account.credentialVersion ?? 1,
    });
    this.notify();
    return { ...account, verifier: "" };
  }
  async signOut() {
    this.sessions.set(null);
    this.notify();
  }
  private actor(db: Database): Account | null {
    const session = this.sessions.get();
    if (!session) return null;
    const account = db.accounts.find((a) => a.id === session.accountId);
    if (
      session.expiresAt <= this.clock().getTime() ||
      !account?.active ||
      (session.credentialVersion ?? 1) !== (account.credentialVersion ?? 1)
    ) {
      this.sessions.set(null);
      return null;
    }
    return account;
  }
  async currentAccount() {
    if (!this.sessions.get()) return null;
    const actor = this.actor(await this.store.read());
    return actor ? { ...actor, verifier: "" } : null;
  }
  async read() {
    const db = await this.store.read();
    const actor = this.actor(db);
    if (!actor)
      throw new AppError(
        "UNAUTHENTICATED",
        "Sign in with an active demonstration account. Your previous session may have expired.",
      );
    return scopedDatabase(db, actor, this.clock().toISOString().slice(0, 10));
  }
  async execute(
    command: Mutation,
    requestId: string,
    expectedRevision?: number,
  ) {
    const verifier = await passwordVerifier(DEMO_PASSWORD);
    const fingerprint = await commandFingerprint(command);
    const currentVerifier =
      command.type === "account.credentials"
        ? await passwordVerifier(command.currentPassword)
        : undefined;
    const newVerifier =
      command.type === "account.credentials" &&
      command.newPassword !== undefined
        ? await passwordVerifier(command.newPassword)
        : undefined;
    const result = await this.store.update((db) => {
      const actor = this.actor(db);
      if (!actor)
        throw new AppError(
          "UNAUTHENTICATED",
          "The demonstration session has expired. Sign in again.",
        );
      const receipt = db.receipts.find(
        (r) => r.key === requestId && r.actorId === actor.id,
      );
      if (receipt) {
        if (receipt.commandFingerprint !== fingerprint)
          throw new AppError(
            "CONFLICT",
            "This request key belongs to a different or older operation. Review existing records and submit with a new request key.",
          );
        return receipt.result;
      }
      if (expectedRevision !== undefined && expectedRevision !== db.revision)
        throw new AppError(
          "CONFLICT",
          "Records changed after this form loaded. Reload the latest data and review your inputs before retrying.",
        );
      const value = applyCommand(db, actor.id, command, {
        verifier,
        now: this.clock().toISOString(),
        id: this.makeId,
        currentVerifier,
        newVerifier,
      });
      db.revision++;
      db.receipts.push({
        key: requestId,
        actorId: actor.id,
        result: value,
        commandFingerprint: fingerprint,
      });
      db.receipts = db.receipts.slice(-200);
      return value;
    });
    this.notify();
    return result;
  }
  async access(command: AccessCommand, requestId: string) {
    if (command.type === "account.verify-activation")
      return applyAccess(await this.store.read(), command, {
        now: this.clock().toISOString(),
        id: this.makeId,
        verifier: "",
      });
    if (
      !["password.request", "account.activate", "password.reset"].includes(
        command.type,
      )
    )
      throw new AppError("VALIDATION", "Unsupported public account operation.");
    if (!requestId.trim())
      throw new AppError("VALIDATION", "A request identifier is required.");
    if (command.type !== "password.request")
      passwordPolicy(command.password, command.confirmPassword);
    const newVerifier =
      command.type !== "password.request"
        ? await passwordVerifier(command.password)
        : undefined;
    const fingerprint = await commandFingerprint(command);
    const receiptKey = `public:${requestId}`;
    const result = await this.store.update((db) => {
      const receipt = db.receipts.find((r) => r.key === receiptKey);
      if (receipt) {
        if (receipt.commandFingerprint !== fingerprint)
          throw new AppError(
            "CONFLICT",
            "This public request key belongs to a different operation.",
          );
        return receipt.result;
      }
      const result = applyAccess(db, command, {
        now: this.clock().toISOString(),
        id: this.makeId,
        verifier: "",
        newVerifier,
      });
      db.revision++;
      const accountId =
        command.type === "password.request"
          ? get(db.accountRequests ?? [], result).accountId
          : result;
      db.receipts.push({
        key: receiptKey,
        actorId: accountId,
        result,
        commandFingerprint: fingerprint,
      });
      db.receipts = db.receipts.slice(-200);
      return result;
    });
    this.notify();
    return result;
  }
  async attachment(id: string): Promise<Attachment> {
    return get((await this.read()).files, id);
  }
  async reset(confirmation: string) {
    if (confirmation !== "RESET DEMO")
      throw new AppError(
        "VALIDATION",
        "Type RESET DEMO exactly to discard browser-local demonstration data.",
      );
    let damaged = false;
    let saved: Database | undefined;
    try {
      saved = await this.store.read();
    } catch (error) {
      if (error instanceof AppError && error.code === "STORAGE_UNAVAILABLE")
        damaged = true;
      else throw error;
    }
    if (!damaged) {
      const actor = this.actor(saved!);
      if (actor?.role !== "Coordinator")
        throw new AppError(
          "FORBIDDEN",
          "Only a coordinator can reset valid demonstration data.",
        );
    }
    const seed = await createSeed(this.clock());
    // Clear the separate session store before the destructive database write.
    // If that write fails, records remain intact and the user can sign in again.
    this.sessions.set(null);
    if (damaged && this.store instanceof IndexedDbStore)
      await this.store.replace(seed);
    else
      await this.store.update((db) => {
        Object.assign(db, seed);
      });
    this.notify();
  }
}

/** A deliberately unavailable client boundary; never silently falls back to demo storage. */
export class UnconnectedApiService implements InternLinkService {
  readonly mode = "api" as const;
  private unavailable(): never {
    throw new AppError(
      "BACKEND_UNAVAILABLE",
      "API mode is not connected. Supply an approved backend adapter; no demonstration data was read or written.",
    );
  }
  async signIn(): Promise<Account> {
    return this.unavailable();
  }
  async access(): Promise<string> {
    return this.unavailable();
  }
  async signOut(): Promise<void> {
    return this.unavailable();
  }
  async currentAccount(): Promise<Account | null> {
    return this.unavailable();
  }
  async read(): Promise<Database> {
    return this.unavailable();
  }
  async execute(): Promise<string> {
    return this.unavailable();
  }
  async attachment(): Promise<Attachment> {
    return this.unavailable();
  }
  async reset(): Promise<void> {
    return this.unavailable();
  }
  subscribe() {
    return () => {};
  }
}
export function createService(
  mode = process.env.NEXT_PUBLIC_DATA_MODE ?? "demo",
): InternLinkService {
  if (mode === "api") return new UnconnectedApiService();
  if (mode !== "demo")
    throw new AppError(
      "BACKEND_UNAVAILABLE",
      "Invalid data mode. Configure demo or provide an approved API adapter.",
    );
  return new DemoService(new IndexedDbStore(), new BrowserSessionStorage());
}
