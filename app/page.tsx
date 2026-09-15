import { fetchMenu } from "@/lib/supabase";
import { getShopSettings } from "@/lib/server/supabaseAdmin";
import HomeClient from "@/components/HomeClient";
import ClosedBanner from "@/components/ClosedBanner";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [{ items }, settings] = await Promise.all([fetchMenu(), getShopSettings()]);
  return (
    <HomeClient menuItems={items} settings={settings}>
      <ClosedBanner
        isOpen={settings.isOpen}
        message={settings.closedMessage}
      />
    </HomeClient>
  );
}
