// @vitest-environment jsdom
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import ContactForm from "@/components/ContactForm";
import { trackContactSubmissionSafely } from "@/lib/analytics";
vi.mock("@/lib/contact", () => ({ WHATSAPP_URL: "https://wa.me/254717338060", PHONE_URL: "tel:+254717338060", SHOP_LOCALITY: "Nairobi CBD" }));
vi.mock("@/lib/analytics", () => ({ trackContactSubmissionSafely: vi.fn() }));
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => {
  if (root) act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const html = renderToStaticMarkup(<ContactForm initialAvailable />);

describe("ContactForm", () => {
  it("labels every box and gives phones the right autofill and keyboard", () => {
    expect(html).toContain('for="contact-name"');
    expect(html).toContain('for="contact-email"');
    expect(html).toContain('for="contact-message"');
    expect(html).toContain('autoComplete="name"');
    expect(html).toContain('autoComplete="email"');
    expect(html).toContain('type="email"');
    expect(html).toContain("<textarea");
  });

  it("marks the three boxes as required and limits how much can be typed", () => {
    expect(html.match(/required=""/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html).toContain('maxLength="80"');
    expect(html).toContain('maxLength="2000"');
  });

  it("holds a hidden trap box that people never see or tab to", () => {
    expect(html).toMatch(/aria-hidden="true"[^>]*>[\s\S]*name="c_ref_check"/);
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('autoComplete="off"');
  });

  it("has a clear send button that is tall enough to tap", () => {
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Send message<\/button>/);
    expect(html).toMatch(/min-h-12/);
  });

  it("starts quiet, with no message and no error showing", () => {
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain('role="status"');
  });

  it("shows no form until the shop has said the form works, so nobody writes a message that cannot be sent", () => {
    const waiting = renderToStaticMarkup(<ContactForm />);
    expect(waiting).not.toContain("<form");
    expect(waiting).not.toContain("<textarea");
  });

  it("shows the WhatsApp and phone fallbacks when the form is unavailable", () => {
    const off = renderToStaticMarkup(<ContactForm initialAvailable={false} />);
    expect(off).not.toContain("<form");
    expect(off).toContain("The message form is unavailable");
    expect(off).toContain('href="https://wa.me/254717338060"');
    expect(off).toContain('href="tel:+254717338060"');
  });

  it("names the trap box something no password manager or browser fills in", () => {
    expect(html).not.toContain('name="website"');
    expect(html).toContain('name="c_ref_check"');
  });

  it("uses no pink", () => {
    expect(html).not.toMatch(/pink|rose|fuchsia/);
  });

  it("tracks only a successful form submission with an empty bot trap", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
    const container = document.createElement("div");
    document.body.append(container);
    await act(async () => {
      root = createRoot(container);
      root.render(<ContactForm initialAvailable />);
    });
    const form = container.querySelector("form");
    expect(form).not.toBeNull();
    const fillContactFields = () => {
      container.querySelector<HTMLInputElement>('[name="name"]')!.value = "Sample Customer";
      container.querySelector<HTMLInputElement>('[name="email"]')!.value = "customer@example.com";
      container.querySelector<HTMLTextAreaElement>('[name="message"]')!.value = "Please send product details.";
    };
    fillContactFields();
    await act(async () => {
      form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(trackContactSubmissionSafely).toHaveBeenCalledWith(true, false);

    vi.mocked(trackContactSubmissionSafely).mockClear();
    fillContactFields();
    const trap = container.querySelector<HTMLInputElement>('[name="c_ref_check"]');
    if (trap) trap.value = "filled by a bot";
    await act(async () => {
      form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(trackContactSubmissionSafely).toHaveBeenCalledWith(true, true);

    vi.mocked(trackContactSubmissionSafely).mockClear();
    if (trap) trap.value = "";
    fillContactFields();
    vi.mocked(fetch).mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: "Temporary failure" }) } as Response);
    await act(async () => {
      form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(trackContactSubmissionSafely).toHaveBeenCalledWith(false, false);
  });
});
