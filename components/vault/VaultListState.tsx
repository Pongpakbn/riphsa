"use client"

// การ์ด state ของกริดรายการ (ประโยค/คำศัพท์) — โหลดพัง / กำลังโหลด / คลังว่าง / ค้นไม่ตรง (+ปุ่มหาคำแปล)
// แยกจาก RiPhSaApp เพราะเดิมโครงนี้ copy 2 ชุด (sentences+vocab) และปุ่ม CTA copy อีก 3 ที่ — แก้ที่เดียวจบ

import { LanguagesIcon, PlusIcon } from "@pongpakbn/icons"
import { EmptyBoxIllustration, ErrorIllustration, NoResultsIllustration } from "@pongpakbn/illustrations"
import { EmptyState, ErrorState, LoadingState, Button } from "@pongpakbn/ui"
import Flag from "@/components/shared/Flag"
import { useI18n } from "@/components/shared/I18nProvider"

type VaultListStateKind = "sentences" | "vocab"

type VaultListStateProps = {
  kind: VaultListStateKind
  state: "load-failed" | "loading" | "empty-corpus" | "no-match"
  langLabel: string
  langCc?: string
  /** "all" = ใช้กับมุมมองทั้งคลัง (เช่น ชั้นหนังสือ) — ข้อความไม่ผูกกับ "ประโยค/คำศัพท์" อย่างใดอย่างหนึ่ง */
  scope?: "list" | "all"
  /** คำค้น (debounced) — ใช้ในข้อความ "ไม่พบ...“X”" */
  query?: string
  /** true = แสดงปุ่ม "หาคำแปลเลย" (parent gate ด้วยคำค้นที่นิ่งแล้ว กันปุ่มโผล่ใต้นิ้ว) */
  showCta?: boolean
  /** คำใกล้เคียงจาก edit distance ("เหมือนว่าจะหมายถึง...") — แสดงตอน no-match กันพิมพ์ผิดนิดเดียวหายไปเลย */
  suggestions?: string[]
  onPickSuggestion?: (q: string) => void
  onRetry?: () => void
  onAddFirst?: () => void
  onFindTranslation?: () => void
}

export default function VaultListState({
  kind,
  state,
  langLabel,
  langCc,
  scope = "list",
  query,
  showCta,
  suggestions,
  onPickSuggestion,
  onRetry,
  onAddFirst,
  onFindTranslation,
}: VaultListStateProps) {
  const { t } = useI18n()
  // คำนาม "ประโยค/คำศัพท์" ตามภาษา UI — scope "all" ไม่ผูกคำนาม (ข้อความพูดถึงทั้งคลัง)
  const noun = scope === "all" ? undefined : t(kind === "sentences" ? "common.nounSentences" : "common.nounVocab")

  if (state === "load-failed") {
    return (
      <ErrorState
        size="sm"
        headingLevel={3}
        className="col-span-full"
        title={
          scope === "all"
            ? t("vault.loadFailedAll", { lang: langLabel })
            : t("vault.loadFailedList", { kind: noun ?? "", lang: langLabel })
        }
        description=""
        illustration={<ErrorIllustration />}
        onRetry={onRetry}
        retryLabel={t("common.retry")}
      />
    )
  }

  if (state === "loading") {
    return (
      <LoadingState
        className="col-span-full"
        label={
          scope === "all"
            ? t("vault.loadingAll", { lang: langLabel })
            : t("vault.loadingList", { kind: noun ?? "", lang: langLabel })
        }
      />
    )
  }

  if (state === "empty-corpus") {
    return (
      <EmptyState
        variant="first-use"
        illustration={<EmptyBoxIllustration />}
        size="sm"
        headingLevel={3}
        className="col-span-full"
        title={
          <>
            {scope === "all" ? t("vault.emptyAll") : t("vault.emptyList", { kind: noun ?? "" })}{" "}
            {langCc && <Flag cc={langCc} className="mx-0.5" />} {langLabel}
          </>
        }
        // CTA เป็นปุ่มจริง + ทางเลือก "หาคำแปลเลย" เพราะ lookup คือ onboarding path ที่ง่ายกว่าพิมพ์เองสำหรับผู้ใช้ใหม่
        primaryAction={
          <Button type="button" variant="secondary" iconStart={<PlusIcon size="sm" />} onClick={onAddFirst}>
            {scope === "all" ? t("vault.addFirstAll") : t("vault.addFirstList", { kind: noun ?? "" })}
          </Button>
        }
        secondaryAction={
          showCta ? (
            <Button
              type="button"
              variant="secondary"
              iconStart={<LanguagesIcon size="sm" className="text-text-brand" />}
              onClick={onFindTranslation}
            >
              {t("vault.findCta")}
            </Button>
          ) : undefined
        }
      />
    )
  }

  // no-match: ค้นแล้วไม่ตรง → เสนอคำใกล้เคียง (ทนพิมพ์ผิด) + แนะนำหาคำแปล (dialog prefill คำค้น)
  return (
    <EmptyState
      variant="no-results"
      illustration={<NoResultsIllustration />}
      size="sm"
      headingLevel={3}
      className="col-span-full"
      // ไม่มีคำค้น = ว่างเพราะตัวกรอง (เช่น ยังไม่มีการ์ดจากแชต) อย่าขึ้นข้อความค้นหาที่คำค้นว่าง
      title={query?.trim() ? t("vault.noMatch", { kind: noun ?? "", query }) : t("vault.noFiltered", { kind: noun ?? "" })}
      description={
        suggestions && suggestions.length > 0 ? (
          <span className="flex flex-wrap items-center justify-center gap-1.5">
            <span>{t("vault.suggestLabel")}</span>
            {suggestions.map((s) => (
              <Button key={s} type="button" variant="secondary" size="sm" onClick={() => onPickSuggestion?.(s)}>
                {s}
              </Button>
            ))}
          </span>
        ) : undefined
      }
      primaryAction={
        showCta ? (
          <Button
            type="button"
            variant="secondary"
            iconStart={<LanguagesIcon size="sm" className="text-text-brand" />}
            onClick={onFindTranslation}
          >
            {t("vault.findCta")}
          </Button>
        ) : undefined
      }
    />
  )
}
