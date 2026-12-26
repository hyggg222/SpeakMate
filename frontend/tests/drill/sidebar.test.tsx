import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import Sidebar from "@/components/dashboard/Sidebar";
import { LanguageProvider } from "@/context/LanguageContext";

vi.mock("next/navigation", () => ({
  usePathname: () => "/stories",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: null } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signOut: vi.fn(async () => ({})),
    },
  }),
}));

describe("Sidebar", () => {
  it("renders an Interview link to /interview", () => {
    render(
      <LanguageProvider>
        <Sidebar />
      </LanguageProvider>,
    );
    const links = screen.getAllByRole("link", { name: "Interview" });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute("href", "/interview");
  });
});
