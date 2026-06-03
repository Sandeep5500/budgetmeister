import { redirect } from "next/navigation";

// Nebula merged into Orbit — keep this route as a redirect for any stale links.
export default function NebulaPage() {
  redirect("/control-center");
}
