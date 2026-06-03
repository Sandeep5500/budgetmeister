import { redirect } from "next/navigation";
// Renamed: Orbit → Control Center. Redirect old links.
export default function OrbitPage() {
  redirect("/control-center");
}
