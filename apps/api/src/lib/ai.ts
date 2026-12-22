import type { Env } from '../types';

export interface AdvisoryAiScreeningResult {
  ran: boolean;
  label: string | null;
  confidence: number | null;
  note: string;
}

/**
 * Advisory AI image screening using Cloudflare Workers AI when bound and opted-in.
 * NEVER treated as proof of location, authenticity, or cleanup completion.
 */
export async function runAdvisoryWasteScreening(
  env: Env,
  imageBytes: Uint8Array,
  optedIn: boolean
): Promise<AdvisoryAiScreeningResult> {
  if (!optedIn) {
    return {
      ran: false,
      label: null,
      confidence: null,
      note: 'Reporter did not opt into advisory AI screening.',
    };
  }

  const aiSetting = await env.DB.prepare(
    `SELECT value_json FROM app_settings WHERE key = 'ai_screening_enabled'`
  ).first<{ value_json: string }>();

  if (aiSetting?.value_json === 'false') {
    return {
      ran: false,
      label: null,
      confidence: null,
      note: 'Advisory AI screening is currently disabled by administrator settings.',
    };
  }

  if (!env.AI) {
    return {
      ran: false,
      label: null,
      confidence: null,
      note: 'Workers AI binding is not configured in this environment; manual faculty verification applies.',
    };
  }

  try {
    const result = (await env.AI.run('@cf/microsoft/resnet-50', {
      image: Array.from(imageBytes),
    })) as Array<{ label?: string; score?: number }> | undefined;

    const top = Array.isArray(result) && result.length > 0 ? result[0] : null;
    if (!top?.label) {
      return {
        ran: true,
        label: 'unclassified',
        confidence: 0,
        note: 'Advisory model returned no confident visual label; human review required.',
      };
    }

    return {
      ran: true,
      label: String(top.label).slice(0, 80),
      confidence: typeof top.score === 'number' ? Number(top.score.toFixed(3)) : null,
      note: 'Advisory AI classification only — requires manual NSS faculty verification.',
    };
  } catch {
    return {
      ran: false,
      label: null,
      confidence: null,
      note: 'Advisory AI check unavailable; proceed with manual review.',
    };
  }
}
