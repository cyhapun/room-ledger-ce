import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { NavLink } from "../nav";
import { loadNavItems } from "../nav-items";

/** The screens without a place in the bar at the bottom of a phone. */
export default async function MorePage() {
  const items = await loadNavItems();
  return (
    <>
      <PageHeader title="Thêm" />
      <Card className="gap-0 divide-y py-0">
        {items
          .filter((item) => !item.main)
          .map((item) => (
            <NavLink
              key={item.href}
              item={item}
              active={false}
              className="flex items-center gap-3 px-4 py-4"
            />
          ))}
      </Card>
    </>
  );
}
