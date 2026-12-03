import type { Metadata } from "next";
import { GeneriranjeKosovnic } from "@/components/razvoj/GeneriranjeKosovnic";
export const metadata: Metadata = { title: "Generiranje kosovnic | Fines - Production" };
export default function Page() { return <GeneriranjeKosovnic />; }
