import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTACT_FORM_NAME, contactFormAvailable, submitContact, targetsFromForm, validateContact, type ContactDeps } from "@/lib/contactForm";

const form = {
  id: "form-1",
  name: CONTACT_FORM_NAME,
  formFields: [
    { id: "a", identifier: "CONTACTS_FIRST_NAME", fieldType: "INPUT", inputOptions: { target: "name_4b1e" } },
    { id: "b", identifier: "CONTACTS_EMAIL", fieldType: "INPUT", inputOptions: { target: "email_7c2d" } },
    { id: "c", identifier: "TEXT_AREA", fieldType: "INPUT", inputOptions: { target: "message_9a3f" } },
    { id: "d", identifier: "SUBMIT_BUTTON", fieldType: "DISPLAY" },
  ],
};

const good = { name: "Jane Wanjiru", email: "jane@example.com", message: "Do you have the Felicity 6 kW inverter in stock?", c_ref_check: "" };

afterEach(() => vi.useRealTimers());

describe("validateContact", () => {
  it("accepts a normal message and trims it", () => {
    const result = validateContact({ ...good, name: "  Jane  ", message: "  Hello, is this inverter available?  " });
    expect(result).toEqual({ ok: true, values: { name: "Jane", email: "jane@example.com", message: "Hello, is this inverter available?" } });
  });

  it("asks for each missing or poor part in plain words", () => {
    const result = validateContact({ name: "", email: "nope", message: "hi", c_ref_check: "" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.name).toMatch(/name/i);
      expect(result.errors.email).toMatch(/email/i);
      expect(result.errors.message).toMatch(/message/i);
    }
  });

  it("refuses text that is too long, so one message cannot fill the inbox", () => {
    const result = validateContact({ ...good, message: "x".repeat(2001) });
    expect(result.ok).toBe(false);
    expect(validateContact({ ...good, name: "n".repeat(81) }).ok).toBe(false);
    expect(validateContact({ ...good, email: `${"a".repeat(250)}@example.com` }).ok).toBe(false);
  });

  it("removes tabs, line breaks and other control characters from the name, and keeps line breaks in the message", () => {
    const result = validateContact({ ...good, name: "Jane\nWanjiru\u0007\t", message: "Line one is here\n\nLine two is here" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.values.name).toBe("Jane Wanjiru");
      expect(result.values.message).toBe("Line one is here\n\nLine two is here");
    }
  });

  it("does not take anything other than text", () => {
    expect(validateContact({ name: 5, email: {}, message: null, c_ref_check: "" } as never).ok).toBe(false);
    expect(validateContact(undefined as never).ok).toBe(false);
  });
});

describe("targetsFromForm", () => {
  it("finds the name, email and message boxes by their kind, whatever Wix called them", () => {
    expect(targetsFromForm(form)).toEqual({ name: "name_4b1e", email: "email_7c2d", message: "message_9a3f" });
  });

  it("gives nothing when the form has another required box that this page does not fill in, since Wix would refuse every message", () => {
    const extra = { id: "e", identifier: "CONTACTS_PHONE", fieldType: "INPUT", inputOptions: { target: "phone_1", required: true } };
    expect(targetsFromForm({ ...form, formFields: [...form.formFields, extra] })).toBeNull();
    const optional = { ...extra, inputOptions: { target: "phone_1", required: false } };
    expect(targetsFromForm({ ...form, formFields: [...form.formFields, optional] })).not.toBeNull();
  });

  it("gives nothing when a box is missing, so a half-built form is never filled in wrongly", () => {
    expect(targetsFromForm({ ...form, formFields: form.formFields.filter((f) => f.identifier !== "TEXT_AREA") })).toBeNull();
    expect(targetsFromForm({ id: "x", name: "y" } as never)).toBeNull();
  });
});

type Call = { path: string; method: string; body?: unknown };

const setup = (opts: { forms?: unknown[]; fullForms?: Record<string, unknown>; readStatuses?: Record<string, number>; submitStatus?: number; throws?: boolean } = {}) => {
  const calls: Call[] = [];
  const deps: ContactDeps = {
    adminFetch: async (path, init) => {
      const method = init?.method ?? "GET";
      calls.push({ path, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (opts.throws) throw new Error("Wix admin token request failed (400 invalid_client)");
      if (method === "GET" && path.includes("formIds=")) {
        const requestedId = new URL(path, "https://wix.invalid").searchParams.get("formIds") ?? "form-1";
        if (opts.readStatuses?.[requestedId]) return new Response("{}", { status: opts.readStatuses[requestedId] });
        const detail = opts.fullForms?.[requestedId] ?? { ...form, id: requestedId };
        return new Response(JSON.stringify({ forms: [detail] }), { status: 200 });
      }
      if (method === "GET") return new Response(JSON.stringify({ forms: opts.forms ?? [{ id: "form-1", name: CONTACT_FORM_NAME }] }), { status: 200 });
      return new Response(JSON.stringify({ submission: { id: "s1" } }), { status: opts.submitStatus ?? 200 });
    },
  };
  return { deps, calls };
};

describe("submitContact", () => {
  it("sends the message to the shop's Contact form so it reaches the Wix inbox", async () => {
    const { deps, calls } = setup();
    const result = await submitContact(deps, good, { fresh: true });
    expect(result.status).toBe(200);
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.path).toBe("/form-submission-service/v4/submissions");
    expect(post.body).toEqual({
      submission: { formId: "form-1", submissions: { name_4b1e: good.name, email_7c2d: good.email, message_9a3f: good.message } },
    });
  });

  it("says thanks without sending anything when the hidden trap box is filled, which only a bot does", async () => {
    const { deps, calls } = setup();
    const result = await submitContact(deps, { ...good, c_ref_check: "http://spam.example" }, { fresh: true });
    expect(result.status).toBe(200);
    expect(calls).toEqual([]);
  });

  it("returns what to fix when the message is not valid, and sends nothing", async () => {
    const { deps, calls } = setup();
    const result = await submitContact(deps, { ...good, email: "bad" }, { fresh: true });
    expect(result.status).toBe(400);
    expect(result.body).toHaveProperty("errors.email");
    expect(calls).toEqual([]);
  });

  it("says the form is not available when it does not exist yet, and points to other ways to reach the shop", async () => {
    const { deps, calls } = setup({ forms: [{ id: "x", name: "Something else" }] });
    const result = await submitContact(deps, good, { fresh: true });
    expect(result.status).toBe(503);
    expect(String((result.body as { error: string }).error)).toMatch(/WhatsApp|call/i);
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("reports a refusal from Wix as a problem on the shop's side, with the cause for whoever sets it up", async () => {
    const { deps } = setup({ submitStatus: 400 });
    const result = await submitContact(deps, good, { fresh: true });
    expect(result.status).toBe(502);
    expect((result.body as { detail?: string }).detail).toMatch(/400/);
  });

  it("does not let a failure reaching Wix escape", async () => {
    const { deps } = setup({ throws: true });
    const result = await submitContact(deps, good, { fresh: true });
    expect(result.status).toBe(502);
    expect((result.body as { detail?: string }).detail).toMatch(/invalid_client/);
  });

  it("remembers the form for a few minutes, so each message does not ask Wix to find it again", async () => {
    const { deps, calls } = setup();
    await submitContact(deps, good, { fresh: true });
    const before = calls.length;
    await submitContact(deps, good);
    expect(calls.length - before).toBe(1);
  });
});

describe("finding the shop's form by name", () => {
  it("accepts case and whitespace changes in the name, as the owner may type it in Wix", async () => {
    for (const name of ["Contact Form", "contact form", "CONTACT FORM", "  Contact form  ", "Contact  form", "Contact\u00a0form"]) {
      const { deps, calls } = setup({ forms: [{ id: "form-1", name }] });
      expect(await contactFormAvailable(deps, { fresh: true })).toBe(true);
      expect(calls.some((c) => c.path.includes("formIds=form-1"))).toBe(true);
    }
  });

  it("sends the message to a form named with a capital F", async () => {
    const { deps, calls } = setup({ forms: [{ id: "form-1", name: "Contact Form" }] });
    const result = await submitContact(deps, good, { fresh: true });
    expect(result.status).toBe(200);
    expect(calls.some((c) => c.path.includes("/form-submission-service/v4/submissions") && c.method === "POST")).toBe(true);
  });

  it("prefers the confirmed form over a case-variant duplicate", async () => {
    const unsupportedField = { id: "phone", identifier: "CONTACTS_PHONE", fieldType: "INPUT", inputOptions: { target: "phone_1", required: true } };
    const { deps, calls } = setup({
      forms: [{ id: "old-form", name: "contact form" }, { id: "good-form", name: "Contact Form" }],
      fullForms: {
        "old-form": { ...form, id: "old-form", formFields: [...form.formFields, unsupportedField] },
        "good-form": { ...form, id: "good-form", formFields: form.formFields.map((field) => ({ ...field, inputOptions: { ...field.inputOptions, target: `good_${field.inputOptions?.target}` } })) },
      },
    });
    const result = await submitContact(deps, good, { fresh: true });
    expect(result.status).toBe(200);
    const post = calls.find((call) => call.method === "POST");
    expect(post?.body).toEqual({
      submission: { formId: "good-form", submissions: { good_name_4b1e: good.name, good_email_7c2d: good.email, good_message_9a3f: good.message } },
    });
  });

  it("prefers the exact Wix form name confirmed by the owner and submits to its fields", async () => {
    const fieldsFor = (prefix: string) => form.formFields.map((field) => ({
      ...field,
      inputOptions: { ...field.inputOptions, target: `${prefix}_${field.inputOptions?.target}` },
    }));
    const { deps, calls } = setup({
      forms: [{ id: "alias-form", name: "contact form" }, { id: "confirmed-form", name: "Contact Form" }],
      fullForms: {
        "alias-form": { ...form, id: "alias-form", formFields: fieldsFor("alias") },
        "confirmed-form": { ...form, id: "confirmed-form", formFields: fieldsFor("confirmed") },
      },
    });
    const result = await submitContact(deps, good, { fresh: true });
    expect(result.status).toBe(200);
    expect(calls.find((call) => call.method === "GET" && call.path.includes("formIds="))?.path).toContain("formIds=confirmed-form");
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      submission: { formId: "confirmed-form", submissions: { confirmed_name_4b1e: good.name, confirmed_email_7c2d: good.email, confirmed_message_9a3f: good.message } },
    });
  });

  it("refuses ambiguous case-variant forms instead of choosing an inbox", async () => {
    const { deps, calls } = setup({
      forms: [{ id: "stale-form", name: "contact form" }, { id: "usable-form", name: "CONTACT FORM" }],
      readStatuses: { "stale-form": 404 },
    });
    const result = await submitContact(deps, good, { fresh: true });
    expect(result.status).toBe(503);
    expect(calls.some((call) => call.path.includes("formIds="))).toBe(false);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("refuses duplicate exact names instead of choosing the first Wix result", async () => {
    const { deps, calls } = setup({
      forms: [{ id: "old-form", name: "Contact Form" }, { id: "confirmed-form", name: "Contact Form" }],
    });
    expect((await submitContact(deps, good, { fresh: true })).status).toBe(503);
    expect(calls.some((call) => call.path.includes("formIds="))).toBe(false);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("does not use an alias when the exact form summary has no ID", async () => {
    const { deps, calls } = setup({
      forms: [{ name: "Contact Form" }, { id: "alias-form", name: "contact form" }],
    });
    expect((await submitContact(deps, good, { fresh: true })).status).toBe(502);
    expect(calls.some((call) => call.path.includes("formIds=alias-form"))).toBe(false);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("does not send to a duplicate form when reading the confirmed form has a transient failure", async () => {
    const { deps, calls } = setup({
      forms: [{ id: "alias-form", name: "contact form" }, { id: "confirmed-form", name: "Contact Form" }],
      readStatuses: { "confirmed-form": 503 },
    });
    const result = await submitContact(deps, good, { fresh: true });
    expect(result.status).toBe(502);
    expect(calls.some((call) => call.method === "GET" && call.path.includes("formIds=alias-form"))).toBe(false);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("does not use an alias when the confirmed form has disappeared from Wix reads", async () => {
    const { deps, calls } = setup({
      forms: [{ id: "alias-form", name: "contact form" }, { id: "confirmed-form", name: "Contact Form" }],
      readStatuses: { "confirmed-form": 404 },
    });
    const result = await submitContact(deps, good, { fresh: true });
    expect(result.status).toBe(502);
    expect(calls.some((call) => call.method === "GET" && call.path.includes("formIds=alias-form"))).toBe(false);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it.each([404, 503])("retries a confirmed form after a %s read failure without caching it as missing", async (status) => {
    vi.useFakeTimers();
    const options = { forms: [{ id: "confirmed-form", name: "Contact Form" }], readStatuses: { "confirmed-form": status } };
    const { deps } = setup(options);
    expect((await submitContact(deps, good, { fresh: true })).status).toBe(502);
    expect((await submitContact(deps, good)).status).toBe(503);
    await vi.advanceTimersByTimeAsync(5_001);
    options.readStatuses["confirmed-form"] = 0;
    expect((await submitContact(deps, good)).status).toBe(200);
  });

  it("does not use an alias when the confirmed form has unsupported required fields", async () => {
    const unsupportedField = { id: "phone", identifier: "CONTACTS_PHONE", fieldType: "INPUT", inputOptions: { target: "phone_1", required: true } };
    const { deps, calls } = setup({
      forms: [{ id: "alias-form", name: "contact form" }, { id: "confirmed-form", name: "Contact Form" }],
      fullForms: {
        "confirmed-form": { ...form, id: "confirmed-form", formFields: [...form.formFields, unsupportedField] },
        "alias-form": { ...form, id: "alias-form" },
      },
    });
    expect((await submitContact(deps, good, { fresh: true })).status).toBe(503);
    expect(calls.some((call) => call.method === "GET" && call.path.includes("formIds=alias-form"))).toBe(false);
    expect(calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("does not cache a temporary failure to read every matching form", async () => {
    vi.useFakeTimers();
    let unavailable = true;
    const deps: ContactDeps = {
      adminFetch: async (path, init) => {
        if ((init?.method ?? "GET") === "GET" && path.includes("formIds=")) {
          return unavailable ? new Response("{}", { status: 503 }) : new Response(JSON.stringify({ forms: [form] }), { status: 200 });
        }
        if ((init?.method ?? "GET") === "GET") return new Response(JSON.stringify({ forms: [{ id: "form-1", name: CONTACT_FORM_NAME }] }), { status: 200 });
        return new Response(JSON.stringify({ submission: { id: "s1" } }), { status: 200 });
      },
    };
    expect((await submitContact(deps, good, { fresh: true })).status).toBe(502);
    expect((await submitContact(deps, good)).status).toBe(503);
    await vi.advanceTimersByTimeAsync(5_001);
    unavailable = false;
    expect((await submitContact(deps, good)).status).toBe(200);
  });

  it("does not cache a 404 from all alias reads as a missing form", async () => {
    vi.useFakeTimers();
    let missing = true;
    const deps: ContactDeps = {
      adminFetch: async (path, init) => {
        if ((init?.method ?? "GET") === "GET" && path.includes("formIds=")) {
          return missing ? new Response("{}", { status: 404 }) : new Response(JSON.stringify({ forms: [form] }), { status: 200 });
        }
        if ((init?.method ?? "GET") === "GET") return new Response(JSON.stringify({ forms: [{ id: "form-1", name: "contact form" }] }), { status: 200 });
        return new Response(JSON.stringify({ submission: { id: "s1" } }), { status: 200 });
      },
    };
    expect((await submitContact(deps, good, { fresh: true })).status).toBe(502);
    expect((await submitContact(deps, good)).status).toBe(503);
    await vi.advanceTimersByTimeAsync(5_001);
    missing = false;
    expect((await submitContact(deps, good)).status).toBe(200);
  });

  it("still ignores a form with a different name", async () => {
    for (const name of ["Contact", "Contact us", "Newsletter", "Contact form 2", ""]) {
      expect(await contactFormAvailable(setup({ forms: [{ id: "x", name }] }).deps, { fresh: true })).toBe(false);
    }
  });
});

describe("contactFormAvailable", () => {
  it("is true when the shop's Contact form exists with its three boxes", async () => {
    const { deps } = setup();
    expect(await contactFormAvailable(deps, { fresh: true })).toBe(true);
  });

  it("is false, without throwing, when the form is missing or Wix cannot be reached", async () => {
    expect(await contactFormAvailable(setup({ forms: [] }).deps, { fresh: true })).toBe(false);
    expect(await contactFormAvailable(setup({ throws: true }).deps, { fresh: true })).toBe(false);
  });

  it("ignores matching form names with no Wix ID", async () => {
    expect(await contactFormAvailable(setup({ forms: [{ name: "Contact Form" }, { id: "", name: "Contact form" }] }).deps, { fresh: true })).toBe(false);
  });

  it("does not ask Wix again straight after finding the form missing", async () => {
    const { deps, calls } = setup({ forms: [] });
    await contactFormAvailable(deps, { fresh: true });
    const before = calls.length;
    await contactFormAvailable(deps);
    expect(calls.length).toBe(before);
  });
});
