import 'server-only';
import { readNeon } from '@/lib/neon';

export type FaceTemplate = { auth_user_id: string; embedding_model: string; descriptors: unknown };

// Only an exact copy may be used; Supabase stays authoritative during migration.
export async function readMatchingNeonFaceTemplate(authUserId: string, current: FaceTemplate): Promise<FaceTemplate> {
  try {
    const [candidate] = await readNeon((tx) => tx.$queryRaw<FaceTemplate[]>`
      SELECT auth_user_id, embedding_model, descriptors
      FROM public.d3_face_biometric_templates
      WHERE auth_user_id = ${authUserId}::uuid
    `);
    if (candidate && candidate.auth_user_id === authUserId && current.auth_user_id === authUserId
      && candidate.embedding_model === current.embedding_model
      && Array.isArray(candidate.descriptors) && Array.isArray(current.descriptors)
      && JSON.stringify(candidate.descriptors) === JSON.stringify(current.descriptors)) return candidate;
  } catch {
    // Missing data and Neon outages preserve the existing verification path.
  }
  return current;
}
