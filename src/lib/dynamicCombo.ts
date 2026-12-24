import { getBrand, type BrandId, type DynamicCombo, type GenerateInput } from "../config/brands";
import { BRAND_CONFIGS, CLOSINGS, STRUCTURES, pickDynamicCombo, resolveBrandKey } from "./dynamicPrompts";

/** 화면에서 직접 고정한 축. 빈 문자열이면 자동으로 뽑는다. */
export type ComboPins = Pick<DynamicCombo, "typeCode" | "structureId" | "closingId">;
export const NO_PINS: ComboPins = { typeCode: "", structureId: "", closingId: "" };

/** 워밍업 글에는 전화번호와 문의 유도를 넣을 수 없어 항상 이 마무리(④)를 쓴다. */
export const WARMUP_CLOSING = "4";

type Option = { label: string };
type BrandConfig = { phone: string; types: Record<string, Option> };
const configs: Record<string, BrandConfig> = BRAND_CONFIGS;
const structures: Record<string, Option & { code: string }> = STRUCTURES;
const closings: Record<string, Option & { code: string; includePhone: boolean }> = CLOSINGS;

export function brandKeyOf(brandId: BrandId): string {
  const key: string | null = resolveBrandKey(getBrand(brandId)?.name ?? "");
  if (!key) throw new Error("동적 프롬프트에 연결되지 않은 업체입니다.");
  return key;
}

export const comboOptions = (brandId: BrandId): Record<keyof ComboPins, [string, string][]> => ({
  typeCode: Object.entries(configs[brandKeyOf(brandId)].types).map(([k, t]) => [k, `${k}. ${t.label}`]),
  structureId: Object.entries(structures).map(([k, s]) => [k, `${s.code}. ${s.label}`]),
  closingId: Object.entries(closings).map(([k, c]) => [k, `${c.code} ${c.label}`]),
});

export const pickCombo = (brandId: BrandId, pins: ComboPins, warmup: boolean): DynamicCombo =>
  pickDynamicCombo(brandKeyOf(brandId), warmup ? { ...pins, closingId: WARMUP_CLOSING } : pins);

/** 요청으로 받은 조합을 확인한다. 배포 전에 열어 둔 화면처럼 조합이 없거나 잘못됐으면 null */
export function toCombo(value: unknown, brandId: BrandId, warmup: boolean): DynamicCombo | null {
  const v = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const [typeCode, structureId] = [String(v.typeCode), String(v.structureId)];
  const closingId = warmup ? WARMUP_CLOSING : String(v.closingId);
  if (
    !Object.hasOwn(configs[brandKeyOf(brandId)].types, typeCode) ||
    !Object.hasOwn(structures, structureId) ||
    !Object.hasOwn(closings, closingId)
  ) {
    return null;
  }
  return { typeCode, structureId, closingId, code: `${typeCode}-${structureId}-${closings[closingId].code}` };
}

export const comboLabel = (brandId: BrandId, combo: DynamicCombo) =>
  [configs[brandKeyOf(brandId)].types[combo.typeCode], structures[combo.structureId], closings[combo.closingId]]
    .map((o) => o.label)
    .join(" · ");

/** 이번 글의 본문 맨 끝에 한 번 쓰기로 한 업체 전화번호. 쓰지 않는 글이면 빈 문자열 */
export const closingPhone = (input: GenerateInput): string =>
  input.mode === "info" && input.combo && closings[input.combo.closingId].includePhone
    ? configs[brandKeyOf(input.brandId)].phone
    : "";

/** 유도 멘트를 비워 두는 글인지. 워밍업과 순수 정보 마감형(④)이 해당한다. */
export const omitsCta = (input: GenerateInput): boolean =>
  input.warmup || (input.mode === "info" && input.combo !== null && !closings[input.combo.closingId].includePhone);
