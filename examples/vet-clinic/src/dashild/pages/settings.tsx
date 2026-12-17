import { definePage } from "@dashild/core";
import { Button } from "@dashild/admin/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@dashild/admin/ui/card";
import { Input } from "@dashild/admin/ui/input";
import { Label } from "@dashild/admin/ui/label";

import { updateClinicSettings } from "../actions/settings";
import { prisma } from "../../lib/prisma";

/**
 * Singleton settings screen: clinic name, without a fake CRUD model.
 *
 * Only admins see the navigation entry; a direct request is rejected by
 * `canView` in AdminPage, and the Server Action checks the role again.
 */
export const settingsPage = definePage({
  slug: "settings",
  label: "Clinic settings",
  icon: "settings",
  group: "Clinic",
  canView: ({ user }) =>
    Boolean(user.organizationId && user.roles?.includes("ADMIN")),

  async render({ user, searchParams }) {
    const organizationId = user.organizationId;
    if (!organizationId) return null;

    const organization = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        name: true,
        _count: { select: { users: true } },
      },
    });

    if (!organization) {
      return (
        <p role="alert" className="text-sm text-destructive">
          The active clinic could not be loaded.
        </p>
      );
    }

    const saved = searchParams.saved === "1";

    return (
      <div className="flex max-w-2xl flex-col gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Clinic settings
          </h1>
          <p className="text-sm text-muted-foreground">
            Singleton configuration for the active clinic.
          </p>
        </div>

        {saved ? (
          <p
            role="status"
            className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm"
          >
            Settings saved.
          </p>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>Clinic</CardTitle>
            <CardDescription>
              {organization._count.users} staff member
              {organization._count.users === 1 ? "" : "s"} in this clinic.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={updateClinicSettings} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="name">Clinic name</Label>
                <Input
                  id="name"
                  name="name"
                  defaultValue={organization.name}
                  required
                  className="min-h-11 sm:min-h-8"
                />
              </div>
              <div>
                <Button type="submit" className="min-h-11 sm:min-h-8">
                  Save changes
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  },
});
