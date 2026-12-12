import { api } from '../lib/api';
import { Product } from "../types";

export interface AIRecommendation {
  productIds: string[];
  reasoning: string;
}

export async function getRecommendations(
  browsingHistory: string[] | null | undefined,
  _allProducts?: Product[]
): Promise<AIRecommendation | null> {
  if (!browsingHistory || browsingHistory.length === 0) return null;

  try {
    // The server uses its own trusted catalog, so we only send what was viewed.
    const res = await api.post('/engine/recommendations', { browsingHistory });
    return res.data;
  } catch (err) {
    console.error("Gemini recommendation failed:", err);
    return null;
  }
}
