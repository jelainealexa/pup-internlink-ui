import { it, expect } from "vitest";
import { reviewFunctions } from "../../scripts/supabase-catalog.mjs";
const partner = {
  signature: "il_partner_write(integer,uuid,jsonb)",
  parameters: ["actor", "request_id", "cmd"],
  result: "integer",
  security_definer: true,
  sets_path: true,
  service_execute: true,
  anon_execute: false,
  authenticated_execute: false,
};
it("separates absent wrappers from compatible and ambiguous ones", () => {
  expect(reviewFunctions([]).il_partner_write).toEqual(["missing"]);
  expect(reviewFunctions([partner]).il_partner_write).toEqual([]);
  expect(reviewFunctions([partner, partner]).il_partner_write).toEqual([
    "unexpected overloads",
  ]);
});
it("reports a changed parameter, return type and grants without calling the routine", () => {
  expect(
    reviewFunctions([
      {
        ...partner,
        result: "void",
        parameters: ["actor_id", "request_id", "cmd"],
        authenticated_execute: true,
        service_execute: false,
      },
    ]).il_partner_write,
  ).toEqual([
    "parameter names",
    "return type",
    "service access",
    "browser execution",
  ]);
});
it("checks table return columns and allows the public date helper", () => {
  const invoker = { ...partner, security_definer: false };
  const rows = {
    ...invoker,
    signature: "il_sections()",
    parameters: [
      "program_code",
      "year_level",
      "section",
      "adviser",
      "students",
      "revision",
    ],
    result:
      "TABLE(program_code text, year_level integer, section text, adviser text, students integer, revision text)",
  };
  const date = {
    ...invoker,
    signature: "internlink_today()",
    parameters: null,
    result: "date",
    anon_execute: true,
    authenticated_execute: true,
  };
  const result = reviewFunctions([rows, date]);
  expect(result.il_sections).toEqual([]);
  expect(result.internlink_today).toEqual([]);
});
