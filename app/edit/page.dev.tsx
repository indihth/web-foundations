import type { Metadata } from "next";
import { GuideEditor } from "@/components/edit/guide-editor";

export const metadata: Metadata = {
  title: "Guide editor",
  robots: { index: false, follow: false },
};

export default function EditPage() {
  return <GuideEditor />;
}
