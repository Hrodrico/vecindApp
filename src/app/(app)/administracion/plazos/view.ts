import { retentionKeys, retentionLabels, retentionOptions } from "@/lib/retention";
import type { RetentionSettings } from "@/types/content";
import type { RetentionFormItem } from "@/components/admin/RetentionForm";

export const RETENTION_HREF = "/administracion/plazos";

/** Los plazos, en el orden en que se muestran. */
export function retentionItems(settings: RetentionSettings): RetentionFormItem[] {
  return retentionKeys.map((key) => ({
    name: key,
    ...retentionLabels[key],
    months: settings[key],
    options: retentionOptions(key),
  }));
}
