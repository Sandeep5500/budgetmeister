import { redirect } from "next/navigation";
// Renamed: Signals → Subscriptions. Redirect old links.
export default function SignalsPage() {
  redirect("/subscriptions");
}
