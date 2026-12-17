"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { prisma } from "../../lib/prisma";
import { getCurrentUser } from "../../lib/session";

/**
 * Singleton clinic settings action.
 *
 * It authorizes on the server on every call: hiding the settings link from
 * the navigation is not what protects this mutation.
 */
export async function updateClinicSettings(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthenticated.");
  if (!user.organizationId || !user.roles?.includes("ADMIN")) {
    throw new Error("Forbidden.");
  }

  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Clinic name is required.");

  await prisma.organization.update({
    where: { id: user.organizationId },
    data: { name },
  });

  revalidatePath("/admin/settings");
  redirect("/admin/settings?saved=1");
}
