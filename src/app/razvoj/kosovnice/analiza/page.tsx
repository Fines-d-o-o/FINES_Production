import type { Metadata } from "next";
import { AnalizaKosovnic } from "@/components/razvoj/AnalizaKosovnic";
export const metadata: Metadata = { title: "Analiza kosovnic | Fines - Production" };
export default function Page() { return <AnalizaKosovnic />; }
