import type { AdviserSpecialMark, Evaluation } from "./domain";

const bands = [
  ["1.0", 97],
  ["1.25", 94],
  ["1.5", 91],
  ["1.75", 88],
  ["2.0", 85],
  ["2.25", 82],
  ["2.5", 79],
  ["2.75", 76],
  ["3.0", 75],
  ["5.0", 65],
] as const;

const specialMarks: Record<AdviserSpecialMark, string> = {
  INC: "Incomplete",
  W: "Withdrawn",
  D: "Dropped",
};

export const adviserGradeOptions = [
  ...bands.map(([mark]) => ({ value: mark, label: mark })),
  ...Object.entries(specialMarks).map(([value, description]) => ({
    value,
    label: `${value} (${description})`,
  })),
];

function isSpecialMark(value: unknown): value is AdviserSpecialMark {
  return typeof value === "string" && Object.hasOwn(specialMarks, value);
}

export function parseAdviserGrade(value: string): number | AdviserSpecialMark {
  return isSpecialMark(value) ? value : Number(value);
}

export function isAdviserGrade(value: unknown) {
  return isSpecialMark(value) || bands.some(([mark]) => Number(mark) === value);
}

export function isEvaluationScore(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}

export function evaluationResult(
  { grade, gradeScale }: Pick<Evaluation, "grade" | "gradeScale">,
  showGrade = false,
): string | undefined {
  if (gradeScale === "PUP") {
    return isSpecialMark(grade)
      ? grade
      : bands.find(([mark]) => Number(mark) === grade)?.[0];
  }
  if (!isEvaluationScore(grade)) return undefined;
  return showGrade
    ? bands.find(([, minimum]) => grade >= minimum && grade <= 100)?.[0]
    : String(grade);
}
