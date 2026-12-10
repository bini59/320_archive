import { AppShell } from "@/app/app-shell";
import { Providers } from "./providers";

export default function AppGroupLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <Providers>
      <AppShell>{children}</AppShell>
    </Providers>
  );
}
