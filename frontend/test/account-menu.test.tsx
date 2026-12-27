import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { axe } from "jest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import FieldValuePanel from "@/components/contracts/detail/FieldValuePanel";
import AccountMenu from "@/components/shell/AccountMenu";
import { useShortcuts } from "@/components/shell/useShortcuts";
import { candidate, evidence, field, review } from "./fixtures/field-review";

const auth = vi.hoisted(() => ({
  role: "admin" as string,
  previewOf: null as string | null,
  isDeveloper: false,
  logout: vi.fn(),
  setPreviewRole: vi.fn(),
}));
const nav = vi.hoisted(() => ({ pathname: "/register" }));

const api = vi.hoisted(() => ({ decideField: vi.fn(), setFieldEvidence: vi.fn(), reviewContractFact: vi.fn() }));

vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/domain-api/contracts", () => api);
vi.mock("@/components/ui/Toast", () => ({ useToast: () => vi.fn() }));
vi.mock("@/components/auth/AuthProvider", () => ({
  useAuth: () => ({
    account: { id: "u-1", email: "dana@example.test", display_name: "Dana Dev", is_active: true, is_developer: auth.isDeveloper, last_login_at: null, memberships: [] },
    role: auth.role,
    previewOf: auth.previewOf,
    setPreviewRole: auth.setPreviewRole,
    logout: auth.logout,
  }),
}));

beforeEach(() => {
  auth.role = "admin";
  auth.previewOf = null;
  auth.isDeveloper = false;
  auth.logout.mockReset();
  auth.setPreviewRole.mockReset();
  api.decideField.mockReset();
  nav.pathname = "/register";
  localStorage.clear();
  for (const name of ["data-theme", "data-text-size", "data-density", "data-style"]) document.documentElement.removeAttribute(name);
});

const trigger = () => screen.getByRole("button", { name: /Kontomenü öffnen$/ });
const menu = () => screen.queryByRole("group", { name: "Kontomenü" });
const stored = () => JSON.parse(localStorage.getItem("medflux.preferences") ?? "{}") as Record<string, unknown>;
const closed = () => waitFor(() => expect(menu()).not.toBeInTheDocument());

async function open(user: UserEvent) {
  await user.click(trigger());
  return screen.getByRole("group", { name: "Kontomenü" });
}

const links = (panel: HTMLElement) => within(panel).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]);

describe("Kontomenü: Inhalt nach Rechten", () => {
  it("zeigt Name, E-Mail und Rolle sowie für Leser nur die allgemeinen Seiten", async () => {
    const user = userEvent.setup();
    auth.role = "viewer";
    render(<AccountMenu />);
    const panel = await open(user);
    expect(within(panel).getByText("Dana Dev")).toBeInTheDocument();
    expect(within(panel).getByText("dana@example.test")).toBeInTheDocument();
    expect(panel.querySelector(".shell-avatar")).toHaveTextContent("D");
    expect(within(panel).getByText("Leser")).toHaveClass("badge");
    expect(trigger()).toHaveAccessibleName("Dana Dev, Leser – Kontomenü öffnen");
    expect(links(panel)).toEqual([["Mein Profil", "/profile"], ["Hilfe & Tastenkürzel", "/hilfe"]]);
    expect(within(panel).queryByRole("button", { name: /Ansicht als Rolle/ })).not.toBeInTheDocument();
    expect(within(panel).queryByRole("switch")).not.toBeInTheDocument();
  });

  it("gibt Administratoren Verwaltung und die Rollenvorschau, aber keine Entwicklung", async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    const panel = await open(user);
    expect(links(panel).map(([label]) => label)).toEqual(["Mein Profil", "Hilfe & Tastenkürzel", "Verwaltung"]);
    expect(within(panel).getByRole("button", { name: /Ansicht als Rolle/ })).toHaveTextContent("Eigene Rolle (Administrator)");
    expect(within(panel).queryByRole("switch")).not.toBeInTheDocument();
  });

  it("zeigt Entwicklern Entwicklung und den Entwicklermodus als Schalter mit Erklärung", async () => {
    const user = userEvent.setup();
    auth.isDeveloper = true;
    render(<AccountMenu />);
    const panel = await open(user);
    expect(links(panel).map(([label]) => label)).toEqual(["Mein Profil", "Hilfe & Tastenkürzel", "Verwaltung", "Entwicklung"]);
    const toggle = within(panel).getByRole("switch", { name: "Entwicklermodus" });
    expect(toggle).toHaveAccessibleDescription("Kontext und API-Zeiten");
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    expect(toggle).toBeChecked();
    expect(stored()).toMatchObject({ developerMode: true });
  });

  it("kennzeichnet die aktuelle Seite", async () => {
    const user = userEvent.setup();
    nav.pathname = "/profile";
    render(<AccountMenu />);
    const panel = await open(user);
    expect(within(panel).getByRole("link", { name: "Mein Profil" })).toHaveAttribute("aria-current", "page");
    expect(within(panel).getByRole("link", { name: "Verwaltung" })).not.toHaveAttribute("aria-current");
  });

  it("meldet ab", async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    const panel = await open(user);
    await user.click(within(panel).getByRole("button", { name: "Abmelden" }));
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});

describe("Kontomenü: Ansicht als Rolle", () => {
  it("markiert die Vorschaurolle und führt zur eigenen Rolle zurück", async () => {
    const user = userEvent.setup();
    auth.role = "viewer";
    auth.previewOf = "admin";
    render(<AccountMenu />);
    const panel = await open(user);
    expect(within(panel).getByText("Vorschau: Leser")).toHaveClass("badge--warning");
    const select = within(panel).getByRole("button", { name: /Ansicht als Rolle/ });
    expect(select).toHaveTextContent("Leser");
    await user.click(select);
    expect(within(panel).getByRole("option", { name: "Leser" })).toHaveAttribute("aria-selected", "true");
    expect(within(panel).getByRole("option", { name: "Prüfer" })).toHaveAttribute("aria-selected", "false");
    await user.click(within(panel).getByRole("option", { name: "Eigene Rolle (Administrator)" }));
    expect(auth.setPreviewRole).toHaveBeenCalledWith(null);
    expect(menu()).toBeInTheDocument();
  });
});

describe("Kontomenü: Öffnen und Schließen", () => {
  it("schließt mit Esc und gibt den Fokus an den Profil-Knopf zurück", async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    await open(user);
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    await closed();
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("schließt bei Klick daneben und beim Seitenwechsel", async () => {
    const user = userEvent.setup();
    const view = render(<><AccountMenu /><button type="button">Daneben</button></>);
    await open(user);
    await user.click(screen.getByRole("button", { name: "Daneben" }));
    await closed();

    await open(user);
    nav.pathname = "/fristen";
    view.rerender(<><AccountMenu /><button type="button">Daneben</button></>);
    await closed();
  });

  it("schließt, wenn die Tab-Taste das Menü verlässt", async () => {
    const user = userEvent.setup();
    render(<><AccountMenu /><button type="button">Danach</button></>);
    const panel = await open(user);
    within(panel).getByRole("button", { name: "Abmelden" }).focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Danach" })).toHaveFocus();
    await closed();
  });

  it("schließt mit Esc zuerst nur die offene Auswahlliste, dann das Menü", async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    const panel = await open(user);
    await user.click(within(panel).getByRole("button", { name: /Ansicht als Rolle/ }));
    expect(within(panel).getByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(within(panel).queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    await closed();
  });
});

// Die Prüfung und die globalen Kürzel hören Tasten am ganzen Fenster ab.
describe("Kontomenü: Tasten bleiben im Menü", () => {
  const openField = () => {
    const item = field({
      fact_key: "dates.start_date", label: "Vertragsbeginn", current: "01.01.2026", status: "conflict", status_label: "Widerspruch", version: "v1",
      candidates: [
        candidate({ key: "a", display: "01.01.2026", value: "01.01.2026", is_current: true, evidence_ids: ["m1"] }),
        candidate({ key: "b", display: "01.02.2026", value: "01.02.2026", is_current: false, evidence_ids: ["n1"] }),
      ],
      evidence: [evidence({ evidence_id: "m1", page: 3, snippet: "Beginn 01.01.2026" }), evidence({ evidence_id: "n1", page: 8, snippet: "Beginn 01.02.2026" })],
    });
    return <FieldValuePanel contractId="c-1" orgSlug="test-klinik" field={item} review={review([item])} documents={[]} canReview
      position={{ index: 0, total: 1 }} nextLabel="Vertragsende" onChanged={vi.fn()} onShowEvidence={vi.fn()} onShowPage={vi.fn()} onPrev={vi.fn()} onNext={vi.fn()} />;
  };

  it("speichert nichts, wenn im Menü Enter, Pfeile oder Kurzbuchstaben gedrückt werden", async () => {
    const user = userEvent.setup();
    api.decideField.mockResolvedValue({ contract_id: "c-1" });
    render(<><AccountMenu />{openField()}</>);
    const panel = await open(user);
    within(panel).getByRole("radio", { name: "Hell" }).focus();
    await user.keyboard("{Enter}");
    await user.click(within(panel).getByRole("button", { name: /Größe in Listen und Tabellen/ }));
    await user.keyboard("{ArrowDown}{Enter}");
    await user.click(within(panel).getByRole("button", { name: /Ansicht als Rolle/ }));
    await user.keyboard("ns{Escape}");
    within(panel).getByRole("link", { name: "Mein Profil" }).focus();
    await user.keyboard("s");
    await user.keyboard("{Escape}");
    await closed();
    expect(api.decideField).not.toHaveBeenCalled();

    // Gegenprobe: außerhalb des Menüs wirken die Tasten der Prüfung weiterhin.
    (document.activeElement as HTMLElement).blur();
    await user.keyboard("s");
    expect(api.decideField).toHaveBeenCalledTimes(1);
  });

  it("lässt globale Kürzel ruhen, solange eine Auswahlliste den Fokus hat", async () => {
    function Shortcuts({ onHelp }: { onHelp: () => void }) {
      useShortcuts(() => {}, onHelp);
      return null;
    }
    const user = userEvent.setup();
    const help = vi.fn();
    render(<><Shortcuts onHelp={help} /><AccountMenu /></>);
    const panel = await open(user);
    await user.click(within(panel).getByRole("button", { name: /Ansicht als Rolle/ }));
    await user.keyboard("?");
    expect(help).not.toHaveBeenCalled();
    within(panel).getByRole("link", { name: "Mein Profil" }).focus();
    await user.keyboard("?");
    expect(help).toHaveBeenCalledTimes(1);
  });

  it("bleibt offen, wenn der Fokus in einen Dialog wandert", async () => {
    const user = userEvent.setup();
    render(<><AccountMenu /><div role="dialog" aria-label="Suche"><input aria-label="Suchfeld" /></div></>);
    const panel = await open(user);
    within(panel).getByRole("link", { name: "Mein Profil" }).focus();
    act(() => screen.getByRole("textbox", { name: "Suchfeld" }).focus());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
  });
});

describe("Kontomenü: Darstellung", () => {
  it("wendet Darstellungsart, Design und Dichte sofort an und speichert sie", async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    const panel = await open(user);
    await user.click(within(panel).getByRole("radio", { name: "Klassisch" }));
    await user.click(within(panel).getByRole("radio", { name: "Dunkel" }));
    await user.click(within(panel).getByRole("radio", { name: "Kompakt" }));
    expect(document.documentElement).toHaveAttribute("data-style", "classic");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(document.documentElement).toHaveAttribute("data-density", "compact");
    expect(stored()).toMatchObject({ designStyle: "classic", theme: "dark", density: "compact" });
    await user.click(within(panel).getByRole("radio", { name: "System" }));
    expect(document.documentElement).not.toHaveAttribute("data-theme");
  });

  it("wechselt in einer Auswahlgruppe mit den Pfeiltasten", async () => {
    // Zweiergruppe: user-event klickt bei Pfeiltasten alle weiteren Optionen der Gruppe durch.
    const user = userEvent.setup();
    render(<AccountMenu />);
    const panel = await open(user);
    const style = within(panel).getByRole("radiogroup", { name: "Darstellungsart" });
    within(style).getByRole("radio", { name: "Modern" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(within(style).getByRole("radio", { name: "Klassisch" })).toBeChecked();
    expect(stored()).toMatchObject({ designStyle: "classic" });
  });

  it("stellt die Größe schrittweise ein, behält an den Enden den Fokus und setzt auf 100 % zurück", async () => {
    localStorage.setItem("medflux.preferences", JSON.stringify({ textSize: "large" }));
    const user = userEvent.setup();
    render(<AccountMenu />);
    const panel = await open(user);
    const size = within(panel).getByRole("group", { name: "Größe der Darstellung" });
    const larger = within(size).getByRole("button", { name: "Größer" });
    expect(within(size).getByText("112,5 %")).toBeInTheDocument();
    await user.click(larger);
    expect(within(size).getByText("125 %")).toBeInTheDocument();
    expect(larger).toHaveAttribute("aria-disabled", "true");
    expect(larger).toHaveFocus();
    await user.click(larger);
    expect(stored()).toMatchObject({ textSize: "xlarge" });

    const reset = within(panel).getByRole("button", { name: "Auf Normal (100 %) zurücksetzen" });
    await user.click(reset);
    expect(within(size).getByText("100 %")).toBeInTheDocument();
    expect(reset).toHaveAttribute("aria-disabled", "true");
    expect(document.documentElement).not.toHaveAttribute("data-text-size");
  });

  it("wählt die Größe für Listen aus und erklärt sie auf Listenseiten", async () => {
    const user = userEvent.setup();
    render(<AccountMenu />);
    const panel = await open(user);
    const select = within(panel).getByRole("button", { name: /Größe in Listen und Tabellen/ });
    expect(select).toHaveTextContent("Wie die Größe oben");
    expect(within(panel).queryByText("Auf dieser Seite gilt die Listengröße.")).not.toBeInTheDocument();
    await user.click(select);
    await user.click(within(panel).getByRole("option", { name: "Klein (87,5 %)" }));
    expect(stored()).toMatchObject({ listTextSize: "small" });
    expect(within(panel).getByText("Auf dieser Seite gilt die Listengröße.")).toBeInTheDocument();
    await user.click(select);
    await user.click(within(panel).getByRole("option", { name: "Wie die Größe oben" }));
    expect(stored()).toMatchObject({ listTextSize: "same" });
  });
});

describe("Kontomenü: Barrierefreiheit", () => {
  it("hat im geöffneten Zustand keine automatisierten Verstöße", async () => {
    const user = userEvent.setup();
    auth.isDeveloper = true;
    const { container } = render(<AccountMenu />);
    const panel = await open(user);
    expect(await axe(container)).toHaveNoViolations();
    await user.click(within(panel).getByRole("button", { name: /Ansicht als Rolle/ }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
