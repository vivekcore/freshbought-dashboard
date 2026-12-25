"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function TeamHome() {
  const router = useRouter();

  useEffect(() => {
    const { pathname } = window.location;
    if (pathname === "/" || pathname === "/team") {
      router.replace("/support");
    }
  }, [router]);

  return null;
}