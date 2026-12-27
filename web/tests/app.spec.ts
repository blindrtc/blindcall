// The app, used as a person would: by what is written on it.

import { type Browser, type Locator, type Page, expect, test } from "@playwright/test";

import jsQR from "jsqr";

import { closed } from "../playwright.config";

const appUrl = "/";

async function open(browser: Browser, name: string, url: string, ...before: (() => void)[]): Promise<Page> {
  const context = await browser.newContext();
  for (const script of before) await context.addInitScript(script);
  const page = await context.newPage();
  page.on("pageerror", (error) => console.log(`[${name}] ${error.message}`));
  await page.goto(url);
  await page.getByLabel("Your name").fill(name);
  return page;
}

async function openRoom(browser: Browser, name: string, how: "Direct" | "Through the server"): Promise<Page> {
  const page = await open(browser, name, appUrl);
  await page.getByText(how, { exact: true }).click();
  await page.getByRole("button", { name: "Open the room" }).click();
  await expect(tile(page, `${name} (you)`)).toBeVisible();
  return page;
}

async function letIn(browser: Browser, admin: Page, name: string, ...before: (() => void)[]): Promise<Page> {
  const page = await open(browser, name, admin.url(), ...before);
  await page.getByRole("button", { name: "Ask to join" }).click();
  await expect(page.getByText("Waiting to be let in")).toBeVisible();
  await admin
    .getByRole("group", { name: `${name} wants to join` })
    .getByRole("button", { name: "Let in" })
    .click();
  await expect(tile(page, `${name} (you)`)).toBeVisible();
  return page;
}

function tile(page: Page, name: string) {
  return page.getByRole("figure", { name, exact: true });
}

async function sees(page: Page, name: string): Promise<void> {
  const width = () => tile(page, name).locator("video").evaluate((video: HTMLVideoElement) => video.videoWidth);
  await expect.poll(width, { timeout: 20_000 }).toBeGreaterThan(0);
}

for (const how of ["Direct", "Through the server"] as const) {
  test(`two people see each other and chat: ${how}`, async ({ browser }) => {
    const alice = await openRoom(browser, "Alice", how);
    const bob = await letIn(browser, alice, "Bob");
    for (const page of [alice, bob]) {
      await page.getByRole("button", { name: "Camera", exact: true }).click();
      await page.getByRole("button", { name: "Microphone", exact: true }).click();
    }
    await sees(alice, "Bob");
    await sees(bob, "Alice");
    await expect(tile(alice, "Bob").getByRole("img", { name: "Microphone off" })).toHaveCount(0);

    await bob.getByRole("button", { name: "Microphone", exact: true }).click();
    await expect(tile(alice, "Bob").getByRole("img", { name: "Microphone off" })).toBeVisible();

    await bob.getByRole("button", { name: "Chat", exact: true }).click();
    await bob.getByLabel("Message", { exact: true }).fill("see https://example.org/a");
    await bob.keyboard.press("Enter");
    await alice.getByRole("button", { name: "Chat", exact: true }).click();
    const messages = alice.getByRole("list", { name: "Messages" });
    await expect(messages).toContainText("Bob");
    await expect(messages.getByRole("link")).toHaveAttribute("href", "https://example.org/a");
  });
}

/** As browsers do since scrolling can be waited for. */
function scrollingWithPromises(): void {
  const scroll = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (this: Element, how) {
    scroll.call(this, how);
    return Promise.resolve() as unknown as undefined;
  };
}

test("the call goes on when a message comes and the chat closes, in a browser whose scrolling returns a promise", async ({
  browser,
}) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob", scrollingWithPromises);
  await bob.getByRole("button", { name: "Chat", exact: true }).click();
  await alice.getByRole("button", { name: "Chat", exact: true }).click();
  for (const text of ["one", "two"]) {
    await alice.getByLabel("Message", { exact: true }).fill(text);
    await alice.keyboard.press("Enter");
    await expect(bob.getByRole("list", { name: "Messages" })).toContainText(text);
  }
  await bob.getByRole("button", { name: "Close" }).click();
  await expect(bob.getByRole("list", { name: "Messages" })).toHaveCount(0);
  await expect(tile(bob, "Alice")).toBeVisible();
});

test("a screen that breaks says so, stops the camera and leads back to the call", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  await bob.getByRole("button", { name: "Camera", exact: true }).click();
  await bob.getByRole("button", { name: "Microphone", exact: true }).click();
  await sees(alice, "Bob");
  const microphoneOff = tile(alice, "Bob").getByRole("img", { name: "Microphone off" });
  await expect(microphoneOff).toHaveCount(0);

  await bob.evaluate(() => {
    Element.prototype.scrollIntoView = () => {
      throw new Error("broken");
    };
  });
  await bob.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(bob.getByText("Something broke")).toBeVisible();
  await expect(microphoneOff).toBeVisible();
  await expect(tile(alice, "Bob").getByText("B", { exact: true })).toBeVisible();

  await bob.getByRole("button", { name: "Back to the call" }).click();
  await expect(tile(bob, "Bob (you)")).toBeVisible();
  await expect(tile(bob, "Alice")).toBeVisible();
});

test("everyone reads the same safety code, and an admin can remove someone", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  for (const page of [alice, bob]) {
    await page.getByRole("button", { name: "People", exact: true }).click();
  }
  const code = await alice.getByTestId("safety-code").textContent();
  expect(code).toMatch(/^\d{5}( \d{5}){5}$/);
  await expect(bob.getByTestId("safety-code")).toHaveText(code ?? "");
  await expect(bob.getByRole("button", { name: "Remove" })).toHaveCount(0);

  await alice.getByRole("button", { name: "Remove" }).click();
  await expect(bob.getByText("An admin removed you from the room.")).toBeVisible();
  await expect(tile(alice, "Bob")).toHaveCount(0);
});

test("whoever stops waiting is no longer asked about", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await open(browser, "Bob", alice.url());
  await bob.getByRole("button", { name: "Ask to join" }).click();
  const card = alice.getByRole("group", { name: "Bob wants to join" });
  await expect(card).toBeVisible();
  await bob.close();
  await expect(card).toHaveCount(0);
});

test("everyone who waits is in one list, which says once what to look out for", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  for (const name of ["Bob", "Carol"]) {
    const page = await open(browser, name, alice.url());
    await page.getByRole("button", { name: "Ask to join" }).click();
    await expect(alice.getByRole("group", { name: `${name} wants to join` })).toBeVisible();
  }
  const waiting = alice.getByRole("region", { name: "Waiting to join" });
  await expect(waiting.getByText("2 people want to join")).toBeVisible();
  await expect(waiting.getByText("Anyone can claim a name.")).toHaveCount(1);

  await waiting.getByRole("group", { name: "Bob wants to join" }).getByRole("button", { name: "Ignore" }).click();
  await expect(waiting.getByRole("group")).toHaveCount(1);
  await waiting.getByRole("button", { name: "Let in" }).click();
  await expect(tile(alice, "Carol")).toBeVisible();
  await expect(waiting).toHaveCount(0);
});

test("a page that reloads comes back without knocking", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Through the server");
  const bob = await letIn(browser, alice, "Bob");
  await bob.reload();
  await expect(tile(bob, "Bob (you)")).toBeVisible({ timeout: 20_000 });
  await expect(tile(bob, "Alice")).toBeVisible();
  await expect(alice.getByRole("group", { name: /wants to join/ })).toHaveCount(0);
});

test("the link works on after whoever made the room has left, also after a reload", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Through the server");
  const bob = await letIn(browser, alice, "Bob");
  const link = alice.url();
  await alice.getByRole("button", { name: "People", exact: true }).click();
  await alice.getByRole("button", { name: "Make admin" }).click();
  await expect(alice.getByRole("button", { name: "Take admin away" })).toBeVisible();
  await alice.getByRole("button", { name: "Leave" }).click();
  await expect(tile(bob, "Alice")).toHaveCount(0);

  const carol = await letIn(browser, bob, "Carol");
  expect(carol.url()).toBe(link);
  await carol.getByRole("button", { name: "Leave" }).click();
  await expect(tile(bob, "Carol")).toHaveCount(0);

  // Alone, so the room closes behind him and he opens it again.
  await bob.reload();
  await expect(tile(bob, "Bob (you)")).toBeVisible({ timeout: 20_000 });
  expect(bob.url()).toBe(link);
  await letIn(browser, bob, "Dave");
});

test("a shared screen is enlarged for the others, who can hide everyone else and still hear them", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Through the server");
  const bob = await letIn(browser, alice, "Bob");
  await alice.getByRole("button", { name: "Microphone", exact: true }).click();
  const share = alice.getByRole("button", { name: "Share screen", exact: true });
  await share.click();
  await expect(share).toHaveAttribute("aria-pressed", "true");
  await expect(tile(alice, "Your screen")).toBeVisible();

  await expect(bob.getByTestId("spotlight").getByRole("figure", { name: "Alice's screen" })).toBeVisible();
  await sees(bob, "Alice's screen");
  await expect(tile(bob, "Alice").getByRole("img", { name: "Microphone off" })).toHaveCount(0);

  const width = async () => (await tile(bob, "Alice's screen").boundingBox())?.width ?? 0;
  const before = await width();
  await bob.getByRole("button", { name: "Hide the others" }).click();
  await expect(tile(bob, "Alice")).toBeHidden();
  await expect.poll(width).toBeGreaterThan(before);
  const playing = () =>
    bob.locator('figure[aria-label="Alice"] video').evaluate((video: HTMLVideoElement) => {
      const sound = (video.srcObject as MediaStream).getAudioTracks();
      return sound.length === 1 && !video.paused && !video.muted;
    });
  expect(await playing()).toBe(true);
  await bob.getByRole("button", { name: "Show the others" }).click();
  await expect(tile(bob, "Alice")).toBeVisible();

  await share.click();
  await expect(tile(bob, "Alice's screen")).toHaveCount(0);
  await expect(bob.getByTestId("grid")).toBeVisible();
  await expect(tile(alice, "Your screen")).toHaveCount(0);
});

test("a screen that the browser stops sharing is gone for everyone", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  const share = alice.getByRole("button", { name: "Share screen", exact: true });
  await share.click();
  await sees(bob, "Alice's screen");
  await tile(alice, "Your screen").locator("video").evaluate((video: HTMLVideoElement) => {
    // What the browser's own "Stop sharing" does.
    const [track] = (video.srcObject as MediaStream).getVideoTracks();
    track?.stop();
    track?.dispatchEvent(new Event("ended"));
  });
  await expect(share).toHaveAttribute("aria-pressed", "false");
  await expect(tile(bob, "Alice's screen")).toHaveCount(0);
});

test("where a page cannot capture the screen there is no button for it", async ({ browser }) => {
  const page = await open(browser, "Alice", appUrl, () => {
    delete (MediaDevices.prototype as Partial<MediaDevices>).getDisplayMedia;
  });
  await page.getByRole("button", { name: "Open the room" }).click();
  await expect(page.getByRole("button", { name: "Camera", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share screen" })).toHaveCount(0);
});

/** Lets a test take the server away from the page and give it back. */
function breakable(): void {
  const page = globalThis as unknown as { loseServer(): void; findServer(): void } & typeof globalThis;
  let lost = false;
  let latest: WebSocket | undefined;
  page.WebSocket = class extends WebSocket {
    constructor(url: string | URL) {
      super(lost ? "ws://127.0.0.1:65000/" : url);
      latest = this;
    }
  };
  // Not `close`, by which the server would know that the client meant it.
  page.loseServer = () => {
    lost = true;
    latest?.onclose?.(new CloseEvent("close"));
  };
  page.findServer = () => {
    lost = false;
  };
}

test("whoever loses the server reads so until it is back, and stays in the call", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Through the server");
  const bob = await letIn(browser, alice, "Bob", breakable);
  const lost = bob.getByRole("status").getByText("Reconnecting");
  await expect(lost).toHaveCount(0);

  await bob.evaluate("loseServer()");
  await expect(lost).toBeVisible();
  await expect(tile(bob, "Alice")).toBeVisible();

  await bob.evaluate("findServer()");
  await expect(lost).toHaveCount(0, { timeout: 15_000 });
  await alice.getByRole("button", { name: "Chat", exact: true }).click();
  await alice.getByLabel("Message", { exact: true }).fill("still there?");
  await alice.keyboard.press("Enter");
  await bob.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(bob.getByRole("list", { name: "Messages" })).toContainText("still there?");
});

test("whoever knocks without reaching the server does not read that an admin was asked", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await open(browser, "Bob", alice.url(), breakable);
  await bob.evaluate("loseServer()");
  await bob.getByRole("button", { name: "Ask to join" }).click();
  await expect(bob.getByText("Connecting to the server")).toBeVisible();
  await expect(bob.getByText("Waiting to be let in")).toHaveCount(0);

  await bob.evaluate("findServer()");
  await expect(bob.getByText("Waiting to be let in")).toBeVisible({ timeout: 15_000 });
});

test("a server with a password asks for it to open a room, and not to join", async ({ browser }) => {
  const toClosed = `{
    const Open = WebSocket;
    window.WebSocket = class extends Open {
      constructor(url) {
        const other = new URL(url);
        other.port = "${closed.port}";
        super(other);
      }
    };
  }`;
  const start = async (name: string, url: string) => {
    const page = await (await browser.newContext()).newPage();
    await page.addInitScript(toClosed);
    await page.goto(url);
    await page.getByLabel("Your name").fill(name);
    return page;
  };
  const alice = await start("Alice", appUrl);
  await alice.getByText("Through the server", { exact: true }).click();
  await expect(alice.getByLabel("Server password")).toHaveCount(0);
  await alice.getByRole("button", { name: "Open the room" }).click();
  await expect(alice.getByRole("alert")).toHaveText("This server asks for a password to open a room.");
  await expect(alice.getByLabel("Your name")).toHaveValue("Alice");

  await alice.getByLabel("Server password").fill("a wrong password");
  await alice.getByRole("button", { name: "Open the room" }).click();
  await expect(alice.getByRole("alert")).toHaveText("That is not the server's password.");

  await alice.getByLabel("Server password").fill(closed.password);
  await alice.getByRole("button", { name: "Open the room" }).click();
  await expect(tile(alice, "Alice (you)")).toBeVisible();

  await alice.reload();
  await expect(tile(alice, "Alice (you)")).toBeVisible();

  const bob = await start("Bob", alice.url());
  await expect(bob.getByLabel("Server password")).toHaveCount(0);
  await bob.getByRole("button", { name: "Ask to join" }).click();
  await expect(alice.getByRole("group", { name: "Bob wants to join" })).toBeVisible();
});

test("whoever waits can give up, with or without the server", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  for (const reachable of [true, false]) {
    const bob = await open(browser, "Bob", alice.url(), breakable);
    if (!reachable) await bob.evaluate("loseServer()");
    await bob.getByRole("button", { name: "Ask to join" }).click();
    await expect(bob.getByText(reachable ? "Waiting to be let in" : "Connecting to the server")).toBeVisible();
    await bob.getByRole("button", { name: "Give up" }).click();
    await expect(bob.getByText("Call ended")).toBeVisible();
    await expect(alice.getByRole("group", { name: "Bob wants to join" })).toHaveCount(0);
  }
});

test("the only admin can leave without the server", async ({ browser }) => {
  const alice = await open(browser, "Alice", appUrl, breakable);
  await alice.getByRole("button", { name: "Open the room" }).click();
  await expect(tile(alice, "Alice (you)")).toBeVisible();
  await letIn(browser, alice, "Bob");
  await alice.evaluate("loseServer()");
  await alice.getByRole("button", { name: "Leave" }).click();
  await expect(alice.getByText("You left the call.")).toBeVisible();
});

test("leaving ends the call and stops the camera", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  await alice.getByRole("button", { name: "Camera", exact: true }).click();
  const video = tile(alice, "Alice (you)").locator("video");
  await sees(alice, "Alice (you)");
  const track = await video.evaluateHandle((element: HTMLVideoElement) => (element.srcObject as MediaStream).getTracks()[0]);
  await alice.getByRole("button", { name: "Leave" }).click();
  await expect(alice.getByText("You left the call.")).toBeVisible();
  expect(await track.evaluate((ended) => ended?.readyState)).toBe("ended");
});

test("a link that is not one says so", async ({ browser }) => {
  const page = await open(browser, "Eve", `${appUrl}#nonsense`);
  await page.getByRole("button", { name: "Ask to join" }).click();
  await expect(page.getByRole("alert")).not.toBeEmpty();
});

async function settings(page: Page, section: string) {
  const dialog = page.getByRole("dialog", { name: "Settings" });
  if (!(await dialog.isVisible())) await page.getByRole("button", { name: "Settings" }).click();
  await dialog.getByRole("button", { name: section, exact: true }).click();
  return dialog;
}

async function closeSettings(dialog: Locator) {
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
}

test("the theme is the system's until someone picks one, which a reload keeps", async ({ browser }) => {
  const page = await open(browser, "Alice", appUrl);
  const dark = () =>
    page.evaluate(() => {
      const context = document.createElement("canvas").getContext("2d");
      if (context === null) throw new Error("no canvas");
      context.fillStyle = getComputedStyle(document.body).backgroundColor;
      context.fillRect(0, 0, 1, 1);
      return (context.getImageData(0, 0, 1, 1).data[0] ?? 255) < 128;
    });
  await page.emulateMedia({ colorScheme: "light" });
  expect(await dark()).toBe(false);
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await dark()).toBe(true);

  await (await settings(page, "Appearance")).getByText("Light", { exact: true }).click();
  expect(await dark()).toBe(false);
  await page.reload();
  expect(await dark()).toBe(false);
  await (await settings(page, "Appearance")).getByText("Dark", { exact: true }).click();
  await page.emulateMedia({ colorScheme: "light" });
  expect(await dark()).toBe(true);
  await (await settings(page, "Appearance")).getByText("System", { exact: true }).click();
  expect(await dark()).toBe(false);
});

test("what closes is animated, unless the person or the system does not want that", async ({ browser }) => {
  const page = await openRoom(browser, "Alice", "Direct");
  const chat = page.getByRole("complementary", { name: "Chat" });
  const lingers = async () => {
    await page.getByRole("button", { name: "Chat", exact: true }).click();
    await expect(chat).toBeVisible();
    const seen = await chat.evaluate(async (panel) => {
      await Promise.allSettled(panel.getAnimations().map((animation) => animation.finished));
      panel.querySelector<HTMLElement>('[aria-label="Close"]')?.click();
      for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame);
      return panel.isConnected;
    });
    await expect(chat).toHaveCount(0);
    return seen;
  };
  const animations = async () => (await settings(page, "Appearance")).getByRole("switch", { name: "Animations" });
  const escape = async () => {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Settings" })).toHaveCount(0);
  };
  expect(await lingers()).toBe(true);

  await expect(await animations()).toBeChecked();
  await (await animations()).uncheck();
  await escape();
  expect(await lingers()).toBe(false);

  await (await animations()).check();
  await escape();
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await lingers()).toBe(false);
});

test("another camera takes over during the call, and is the one used next time", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  const camera = alice.getByRole("button", { name: "Camera", exact: true });
  const inUse = () =>
    alice
      .locator('figure[aria-label="Alice (you)"] video')
      .evaluate((video: HTMLVideoElement) => (video.srcObject as MediaStream).getVideoTracks()[0]?.label);
  await camera.click();
  await sees(bob, "Alice");
  expect(await inUse()).toBe("fake_device_0");

  const dialog = await settings(alice, "Video");
  await dialog.getByLabel("Camera").selectOption({ label: "fake_device_1" });
  await expect.poll(inUse).toBe("fake_device_1");
  await alice.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(camera).toHaveAttribute("aria-pressed", "true");
  await sees(bob, "Alice");

  await camera.click();
  await expect(camera).toHaveAttribute("aria-pressed", "false");
  await camera.click();
  await expect.poll(inUse).toBe("fake_device_1");
});

test("someone with more than one camera picks it beside the button", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const inUse = () =>
    alice
      .locator('figure[aria-label="Alice (you)"] video')
      .evaluate((video: HTMLVideoElement) => (video.srcObject as MediaStream).getVideoTracks()[0]?.label);
  await alice.getByRole("button", { name: "Camera", exact: true }).click();
  await expect.poll(inUse).toBe("fake_device_0");

  await alice.getByRole("button", { name: "Choose a camera" }).click();
  const list = alice.getByRole("group", { name: "Cameras" });
  await expect(list.getByRole("button", { name: "fake_device_0" })).toHaveAttribute("aria-pressed", "true");
  await list.getByRole("button", { name: "fake_device_1" }).click();
  await expect.poll(inUse).toBe("fake_device_1");
  await expect(list).toBeHidden();

  const dialog = await settings(alice, "Video");
  await expect(dialog.getByLabel("Camera").locator("option:checked")).toHaveText("fake_device_1");
});

test("nobody with one camera is asked which", async ({ browser }) => {
  const alice = await open(browser, "Alice", appUrl, () => {
    const original = MediaDevices.prototype.enumerateDevices;
    MediaDevices.prototype.enumerateDevices = async function () {
      const all = await original.call(this);
      const first = all.find(({ kind }) => kind === "videoinput");
      return all.filter((device) => device.kind !== "videoinput" || device === first);
    };
  });
  await alice.getByRole("button", { name: "Open the room" }).click();
  await alice.getByRole("button", { name: "Camera", exact: true }).click();
  await sees(alice, "Alice (you)");
  await expect(alice.getByRole("button", { name: "Choose a camera" })).toHaveCount(0);
});

test("a chosen camera that is gone leaves the browser's own choice", async ({ browser }) => {
  const alice = await open(browser, "Alice", appUrl, () => {
    localStorage.setItem("blindcall.settings", JSON.stringify({ camera: "unplugged" }));
  });
  await alice.getByRole("button", { name: "Open the room" }).click();
  await alice.getByRole("button", { name: "Camera", exact: true }).click();
  await sees(alice, "Alice (you)");
});

test("settings show that the microphone hears, and let go of it when they close", async ({ browser }) => {
  const page = await open(browser, "Alice", appUrl, () => {
    const opened: MediaStreamTrack[] = [];
    Object.assign(globalThis, { opened });
    const original = MediaDevices.prototype.getUserMedia;
    MediaDevices.prototype.getUserMedia = async function (wanted) {
      const stream = await original.call(this, wanted);
      opened.push(...stream.getTracks());
      return stream;
    };
  });
  const dialog = await settings(page, "Audio");
  // Chromium's microphone only beeps, for a moment each second.
  await dialog.getByRole("meter", { name: "Input level" }).evaluate(
    (meter) =>
      new Promise<void>((resolve) => {
        const look = () => (Number(meter.getAttribute("aria-valuenow")) > 0 ? resolve() : requestAnimationFrame(look));
        look();
      }),
  );
  await settings(page, "Video");
  await expect
    .poll(() => dialog.locator("video").evaluate((video: HTMLVideoElement) => video.videoWidth))
    .toBeGreaterThan(0);
  await closeSettings(dialog);
  await expect(dialog).toHaveCount(0);
  const states = () =>
    page.evaluate(() =>
      (globalThis as unknown as { opened: MediaStreamTrack[] }).opened.map((track) => track.readyState),
    );
  await expect.poll(states).toEqual(["ended", "ended"]);
});

/** What a phone would read off the picture. */
async function readCode(code: Locator): Promise<string | undefined> {
  const { pixels, side } = await code.evaluate(async (svg) => {
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await image.decode();
    const side = 600;
    const canvas = Object.assign(document.createElement("canvas"), { width: side, height: side });
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0, side, side);
    return { pixels: [...context.getImageData(0, 0, side, side).data], side };
  });
  return jsQR(new Uint8ClampedArray(pixels), side, side)?.data;
}

test("the room's link can be copied or read off a code, for as many people as needed", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  await alice.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await alice.getByRole("button", { name: "Room link" }).click();
  const dialog = alice.getByRole("dialog", { name: "Room link" });
  await expect(dialog.getByRole("textbox", { name: "Link" })).toHaveValue(alice.url());
  await dialog.getByRole("button", { name: "Copy" }).click();
  await expect(dialog.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await alice.evaluate(() => navigator.clipboard.readText())).toBe(alice.url());
  expect(await readCode(dialog.getByRole("img", { name: "QR code of the link" }))).toBe(alice.url());

  const bob = await open(browser, "Bob", alice.url());
  await bob.getByRole("button", { name: "Ask to join" }).click();
  await expect(bob.getByText("Waiting to be let in")).toBeVisible();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await alice.getByRole("group", { name: "Bob wants to join" }).getByRole("button", { name: "Let in" }).click();
  await expect(tile(bob, "Bob (you)")).toBeVisible();
});

test("someone can be made quieter or silent, for whoever asks alone", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  const carol = await letIn(browser, alice, "Carol");
  await bob.getByRole("button", { name: "Microphone", exact: true }).click();
  const heard = (page: Page) =>
    tile(page, "Bob")
      .locator("video")
      .evaluate(({ volume, muted }: HTMLVideoElement) => ({ volume, muted }));
  await expect.poll(() => heard(alice)).toEqual({ volume: 1, muted: false });

  await tile(alice, "Bob").hover();
  await alice.getByRole("button", { name: "Volume of Bob" }).click();
  const menu = alice.getByRole("group", { name: "Volume of Bob" });
  await menu.getByRole("slider", { name: "Volume" }).fill("40");
  expect(await heard(alice)).toEqual({ volume: 0.4, muted: false });
  await menu.getByRole("button", { name: "Mute" }).click();
  expect((await heard(alice)).muted).toBe(true);
  await expect(menu.getByRole("slider", { name: "Volume" })).toHaveValue("40");
  await alice.keyboard.press("Escape");
  await expect(tile(alice, "Bob").getByRole("img", { name: "Muted for you" })).toBeVisible();

  await tile(alice, "Bob").click({ button: "right" });
  await menu.getByRole("button", { name: "Mute" }).click();
  expect(await heard(alice)).toEqual({ volume: 0.4, muted: false });

  // Bob comes back as another member of the group, and is the same person.
  await bob.reload();
  await expect(tile(bob, "Bob (you)")).toBeVisible();
  await bob.getByRole("button", { name: "Microphone", exact: true }).click();
  await expect.poll(() => heard(alice)).toEqual({ volume: 0.4, muted: false });
  await expect.poll(() => heard(carol)).toEqual({ volume: 1, muted: false });
  await expect(alice.getByRole("button", { name: "Volume of Alice (you)" })).toHaveCount(0);
});

for (const filters of [true, false]) {
  test(`the whole system's sound is ${filters ? "offered where" : "left out unless"} the browser keeps the call out of it`, async ({
    browser,
  }) => {
    const alice = await open(browser, "Alice", appUrl, () => {
      const original = MediaDevices.prototype.getDisplayMedia;
      MediaDevices.prototype.getDisplayMedia = function (wanted) {
        Object.assign(globalThis, { wanted });
        return original.call(this, { video: true });
      };
    });
    await alice.evaluate((filters) => {
      const { restrictOwnAudio: _, ...others } = navigator.mediaDevices.getSupportedConstraints() as Record<string, boolean>;
      navigator.mediaDevices.getSupportedConstraints = () => (filters ? { ...others, restrictOwnAudio: true } : others);
    }, filters);
    await alice.getByRole("button", { name: "Open the room" }).click();
    await alice.getByRole("button", { name: "Share screen", exact: true }).click();
    await expect(tile(alice, "Your screen")).toBeVisible();
    expect(await alice.evaluate(() => (globalThis as unknown as { wanted: unknown }).wanted)).toEqual({
      video: true,
      audio: { restrictOwnAudio: true },
      systemAudio: filters ? "include" : "exclude",
      windowAudio: "window",
    });
  });
}

test("the sound of a shared screen is changed apart from the voice of whoever shares it", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Through the server");
  const bob = await letIn(browser, alice, "Bob", () => {
    const original = MediaDevices.prototype.getDisplayMedia;
    MediaDevices.prototype.getDisplayMedia = async function (wanted) {
      const [picture] = (await original.call(this, wanted)).getVideoTracks();
      const [sound] = (await navigator.mediaDevices.getUserMedia({ audio: true })).getAudioTracks();
      return new MediaStream([picture!, sound!]);
    };
  });
  await bob.getByRole("button", { name: "Microphone", exact: true }).click();
  await bob.getByRole("button", { name: "Share screen", exact: true }).click();
  const heard = (name: string) =>
    tile(alice, name)
      .locator("video")
      .evaluate(({ volume, muted }: HTMLVideoElement) => ({ volume, muted }));
  await expect.poll(() => heard("Bob's screen")).toEqual({ volume: 1, muted: false });
  await expect.poll(() => heard("Bob")).toEqual({ volume: 1, muted: false });

  await tile(alice, "Bob's screen").click({ button: "right" });
  const menu = alice.getByRole("group", { name: "Volume of Bob's screen" });
  await menu.getByRole("slider", { name: "Volume" }).fill("30");
  await menu.getByRole("button", { name: "Mute" }).click();
  await alice.keyboard.press("Escape");
  expect(await heard("Bob's screen")).toEqual({ volume: 0.3, muted: true });
  expect(await heard("Bob")).toEqual({ volume: 1, muted: false });

  // Shared again, it is as loud as it was left.
  const share = bob.getByRole("button", { name: "Share screen", exact: true });
  await share.click();
  await expect(tile(alice, "Bob's screen")).toHaveCount(0);
  await share.click();
  await expect.poll(() => heard("Bob's screen")).toEqual({ volume: 0.3, muted: true });
});

test("the menu of a screen shared without sound says so", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob", () => {
    const original = MediaDevices.prototype.getDisplayMedia;
    MediaDevices.prototype.getDisplayMedia = async function (wanted) {
      return new MediaStream((await original.call(this, wanted)).getVideoTracks());
    };
  });
  await bob.getByRole("button", { name: "Share screen", exact: true }).click();
  await sees(alice, "Bob's screen");
  const menu = alice.getByRole("group", { name: "Volume of Bob's screen" });
  await tile(alice, "Bob's screen").click({ button: "right" });
  await expect(menu).toContainText("shared without sound");
  await expect(menu.getByRole("slider")).toHaveCount(0);
  await alice.keyboard.press("Escape");
  await tile(alice, "Bob's screen").hover();
  await alice.getByRole("button", { name: "Volume of Bob's screen" }).click();
  await expect(menu).toBeVisible();
});

test("a picture glides to its new place, unless animations are off", async ({ browser }) => {
  const alice = await open(browser, "Alice", appUrl, () => {
    const page = globalThis as unknown as { glided: number };
    page.glided = 0;
    const original = Document.prototype.startViewTransition;
    Document.prototype.startViewTransition = function (change) {
      page.glided += 1;
      return original.call(this, change);
    };
  });
  await alice.getByRole("button", { name: "Open the room" }).click();
  const glided = () => alice.evaluate(() => (globalThis as unknown as { glided: number }).glided);
  await tile(alice, "Alice (you)").dblclick();
  await expect(alice.getByRole("button", { name: "Back to the grid" })).toBeAttached();
  expect(await glided()).toBe(1);

  const dialog = await settings(alice, "Appearance");
  await dialog.getByRole("switch", { name: "Animations" }).click();
  await closeSettings(dialog);
  await tile(alice, "Alice (you)").dblclick();
  await expect(alice.getByRole("button", { name: "Enlarge Alice (you)" })).toBeAttached();
  expect(await glided()).toBe(1);
});

test("a picture glides both ways to where it stays", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  for (const name of ["Bob", "Carol"]) await letIn(browser, alice, name);
  const width = async () => Math.round((await tile(alice, "Bob").boundingBox())?.width ?? 0);
  // Where the browser takes it to be going, which it asks once.
  const goal = () =>
    alice.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const original = Document.prototype.startViewTransition;
          document.startViewTransition = (change) => {
            const transition = original.call(document, change);
            const bob = () => document.querySelector('figure[aria-label="Bob"]')!.getBoundingClientRect().width;
            void transition.updateCallbackDone.then(() => resolve(Math.round(bob())));
            return transition;
          };
          document.querySelector('figure[aria-label="Bob"]')!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
        }),
    );
  const small = await width();
  const large = await goal();
  await expect.poll(width).toBeGreaterThan(small);
  expect(large).toBe(await width());
  expect(await goal()).toBe(small);
});

test("the developer page is there for whoever asks for it, and stays", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const dialog = await settings(alice, "Appearance");
  await expect(dialog.getByRole("button", { name: "Developer" })).toHaveCount(0);
  await dialog.getByRole("switch", { name: "Developer page" }).click();
  await expect(dialog.getByRole("button", { name: "Developer" })).toBeVisible();
  await alice.reload();
  await settings(alice, "Developer");
  await expect(dialog.getByLabel("Version")).toHaveText(/^\d+\.\d+\.\d+$/);
});

test("the developer page counts the frames of the call", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  await bob.getByRole("button", { name: "Camera", exact: true }).click();
  await sees(alice, "Bob");
  await (await settings(alice, "Appearance")).getByRole("switch", { name: "Developer page" }).click();
  const dialog = await settings(alice, "Developer");
  const frames = async () => Number(await dialog.getByLabel("Frames decrypted").textContent());
  await expect.poll(frames, { timeout: 10_000 }).toBeGreaterThan(0);
});

/** Counts the sounds the page plays: each rings in a room of its own. */
function countSounds(): void {
  const page = globalThis as unknown as { sounds: number };
  page.sounds = 0;
  const original = AudioContext.prototype.createConvolver;
  AudioContext.prototype.createConvolver = function () {
    page.sounds += 1;
    return original.call(this);
  };
}

const heard = (page: Page) => page.evaluate(() => (globalThis as unknown as { sounds: number }).sounds);

test("each thing that happens in the call makes one sound, and what is no news makes none", async ({ browser }) => {
  const alice = await open(browser, "Alice", appUrl, countSounds);
  await alice.getByText("Through the server").click();
  await alice.getByRole("button", { name: "Open the room" }).click();
  await expect(tile(alice, "Alice (you)")).toBeVisible();
  const hears = async (count: number) => {
    await expect.poll(() => heard(alice)).toBe(count);
    // Long enough for one too many, and for the same sound to be new again.
    await alice.waitForTimeout(700);
    expect(await heard(alice)).toBe(count);
  };
  await hears(0);

  const bob = await open(browser, "Bob", alice.url(), countSounds);
  await bob.getByRole("button", { name: "Ask to join" }).click();
  await hears(1);
  await alice.getByRole("button", { name: "Let in" }).click();
  await expect(tile(bob, "Bob (you)")).toBeVisible();
  await hears(2);
  expect(await heard(bob)).toBe(0);

  await bob.getByRole("button", { name: "Chat", exact: true }).click();
  await bob.getByLabel("Message", { exact: true }).fill("hello");
  await bob.keyboard.press("Enter");
  await hears(3);
  await bob.getByRole("button", { name: "Share screen" }).click();
  await hears(4);
  expect(await heard(bob)).toBe(0);

  const microphone = alice.getByRole("button", { name: "Microphone", exact: true });
  await microphone.click();
  await hears(5);
  await microphone.click();
  await hears(6);

  await bob.reload();
  await expect(tile(bob, "Alice")).toBeVisible({ timeout: 20_000 });
  await hears(6);
  await bob.getByRole("button", { name: "Leave" }).click();
  await hears(7);
  await alice.getByRole("button", { name: "Leave" }).click();
  await hears(8);
});

test("the server lost and found again are heard, but not by whoever is still outside", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Through the server");
  const bob = await letIn(browser, alice, "Bob", breakable, countSounds);
  expect(await heard(bob)).toBe(0);
  await bob.evaluate("loseServer()");
  await expect.poll(() => heard(bob)).toBe(1);
  await bob.evaluate("findServer()");
  await expect.poll(() => heard(bob), { timeout: 15_000 }).toBe(2);

  const carol = await open(browser, "Carol", alice.url(), breakable, countSounds);
  await carol.getByRole("button", { name: "Ask to join" }).click();
  await expect(carol.getByText("Waiting to be let in")).toBeVisible();
  await carol.evaluate("loseServer()");
  await expect(carol.getByText("Connecting to the server")).toBeVisible();
  expect(await heard(carol)).toBe(0);
});

test("sounds can be turned off, which a reload keeps", async ({ browser }) => {
  const alice = await open(browser, "Alice", appUrl, countSounds);
  const dialog = await settings(alice, "Audio");
  await dialog.getByRole("switch", { name: "Sounds" }).click();
  await alice.reload();
  await settings(alice, "Audio");
  await expect(dialog.getByRole("switch", { name: "Sounds" })).not.toBeChecked();
  await closeSettings(dialog);
  await alice.getByLabel("Your name").fill("Alice");
  await alice.getByRole("button", { name: "Open the room" }).click();
  await alice.getByRole("button", { name: "Microphone", exact: true }).click();
  await alice.getByRole("button", { name: "Leave" }).click();
  await expect(alice.getByText("You left the call.")).toBeVisible();
  expect(await heard(alice)).toBe(0);
});

/** A microphone that hears nothing but a steady hiss. Keeps what it was asked for, and what it gave. */
function hissing(): void {
  const page = globalThis as unknown as { asked: unknown[]; opened: MediaStreamTrack[] };
  Object.assign(page, { asked: [], opened: [] });
  MediaDevices.prototype.getUserMedia = async (wanted) => {
    const context = new AudioContext();
    const hiss = context.createBufferSource();
    hiss.buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = hiss.buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = (Math.random() - 0.5) * 0.3;
    hiss.loop = true;
    const { stream } = hiss.connect(context.createMediaStreamDestination()) as MediaStreamAudioDestinationNode;
    hiss.start();
    page.asked.push((wanted?.audio as MediaTrackConstraints).noiseSuppression);
    page.opened.push(...stream.getTracks());
    return stream;
  };
}

const microphones = (page: Page) =>
  page.evaluate(() => {
    const { asked, opened } = globalThis as unknown as { asked: unknown[]; opened: MediaStreamTrack[] };
    return { asked, states: opened.map((track) => track.readyState) };
  });

const hum = async (page: Page) =>
  Number(await page.getByRole("meter", { name: "Input level" }).getAttribute("aria-valuenow"));

test("strong noise suppression takes a hiss away, and lets go of the microphone after", async ({ browser }) => {
  const page = await open(browser, "Alice", appUrl, hissing);
  const dialog = await settings(page, "Audio");
  await expect.poll(() => hum(page)).toBeGreaterThan(20);
  await dialog.getByText("Off", { exact: true }).click();
  await expect.poll(() => hum(page)).toBeGreaterThan(20);
  await dialog.getByText("Strong", { exact: true }).click();
  await expect.poll(async () => (await microphones(page)).states).toEqual(["ended", "ended", "live"]);
  // The level starts at nothing, before RNNoise has given anything back.
  await page.waitForTimeout(1500);
  await expect.poll(() => hum(page)).toBeLessThan(5);
  expect((await microphones(page)).asked).toEqual([true, false, false]);

  await closeSettings(dialog);
  await expect.poll(async () => (await microphones(page)).states).toEqual(["ended", "ended", "ended"]);
  await page.reload();
  await settings(page, "Audio");
  await expect(dialog.getByRole("radio", { name: "Strong" })).toBeChecked();
});

test("noise suppression that does not load leaves the browser's own", async ({ browser }) => {
  const page = await open(browser, "Alice", appUrl, hissing);
  await page.evaluate(() => (AudioWorklet.prototype.addModule = () => Promise.reject(new Error("offline"))));
  const dialog = await settings(page, "Audio");
  await dialog.getByText("Strong", { exact: true }).click();
  await expect.poll(async () => (await microphones(page)).asked).toEqual([true, false, true]);
  await expect.poll(async () => (await microphones(page)).states).toEqual(["ended", "ended", "live"]);
  await expect(page.getByText("Strong noise suppression did not start")).toBeVisible();
});

test("noise suppression changes during a call, and a microphone that is unplugged is turned off", async ({ browser }) => {
  const page = await open(browser, "Alice", appUrl, hissing);
  await page.getByRole("button", { name: "Open the room" }).click();
  const microphone = page.getByRole("button", { name: "Microphone", exact: true });
  await microphone.click();
  await expect(microphone).toHaveAttribute("aria-pressed", "true");
  const dialog = await settings(page, "Audio");
  await dialog.getByText("Strong", { exact: true }).click();
  await expect.poll(async () => (await microphones(page)).states).toEqual(["ended", "live"]);
  await closeSettings(dialog);
  await expect(microphone).toHaveAttribute("aria-pressed", "true");
  // Unplugged again and again, as nothing here shows when RNNoise has loaded.
  await expect(async () => {
    await page.evaluate(() =>
      (globalThis as unknown as { opened: MediaStreamTrack[] }).opened.at(-1)!.dispatchEvent(new Event("ended")),
    );
    await expect(microphone).toHaveAttribute("aria-pressed", "false", { timeout: 200 });
  }).toPass({ timeout: 10_000 });
  expect((await microphones(page)).states).toEqual(["ended", "ended"]);
});

test("someone can hear their own microphone until they close the settings", async ({ browser }) => {
  const page = await open(browser, "Alice", appUrl, hissing);
  const dialog = await settings(page, "Audio");
  const own = dialog.locator("audio");
  await expect(own).toHaveCount(0);
  await dialog.getByRole("switch", { name: "Hear yourself" }).click();
  const playing = () =>
    own.evaluate((audio: HTMLAudioElement) => !audio.paused && (audio.srcObject as MediaStream | null)?.active === true);
  await expect.poll(playing).toBe(true);
  await dialog.getByText("Strong", { exact: true }).click();
  await expect.poll(async () => (await microphones(page)).states).toEqual(["ended", "live"]);
  await expect.poll(playing).toBe(true);
  await closeSettings(dialog);
  await settings(page, "Audio");
  await expect(dialog.getByRole("switch", { name: "Hear yourself" })).not.toBeChecked();
});

/** A picture of 3 by 2 pixels. */
const PICTURE = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAIAAAASFvFNAAAAEElEQVR4nGP4z8AAQWCSAQAp2gP9TvDDUQAAAABJRU5ErkJggg=="),
  (character) => character.charCodeAt(0),
);

const give = (page: Page) => page.getByRole("button", { name: "Send", exact: true }).click();

/** Gives someone's browser a file, as its own window for picking one would. */
async function attach(page: Page, name: string, mimeType: string, bytes: Uint8Array): Promise<void> {
  // Node's own kind of bytes, for which this project has no types.
  const { Buffer } = globalThis as unknown as { Buffer: { from(bytes: Uint8Array): never } };
  await page.getByLabel("Attach a file").setInputFiles({ name, mimeType, buffer: Buffer.from(bytes) });
}

async function openChat(...pages: Page[]): Promise<void> {
  for (const page of pages) await page.getByRole("button", { name: "Chat", exact: true }).click();
}

test("a picture goes to the others sealed, and is fetched only by whoever asks for it", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  await openChat(alice, bob);
  const fetched: string[] = [];
  alice.on("request", (request) => {
    if (request.url().includes("/files/")) fetched.push(request.url());
  });
  await attach(bob, "tatil fotoğrafı.png", "image/png", PICTURE);
  await give(bob);
  const messages = alice.getByRole("list", { name: "Messages" });
  await expect(messages).toContainText("tatil fotoğrafı.png");
  await expect(messages).toContainText("Bob");
  await alice.waitForTimeout(500);
  expect(fetched).toEqual([]);

  await messages.getByRole("button", { name: "Show" }).click();
  const picture = messages.getByRole("img", { name: "tatil fotoğrafı.png" });
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([3, 2]);
  const sealed = new Uint8Array(await (await alice.request.get(fetched[0]!)).body());
  expect(sealed.length).toBe(PICTURE.length + 16);
  expect(sealed.slice(0, 8)).not.toEqual(PICTURE.slice(0, 8));

  await messages.getByRole("button", { name: "Enlarge tatil fotoğrafı.png" }).click();
  const large = alice.getByRole("dialog", { name: "tatil fotoğrafı.png" });
  await expect(large.getByRole("img")).toBeVisible();
  await alice.keyboard.press("Escape");
  await expect(large).toHaveCount(0);

  const [saved] = await Promise.all([alice.waitForEvent("download"), messages.getByRole("button", { name: "Download" }).click()]);
  expect(saved.suggestedFilename()).toBe("tatil fotoğrafı.png");
  const chunks: number[] = [];
  for await (const chunk of await saved.createReadStream()) chunks.push(...(chunk as Uint8Array));
  expect(chunks).toEqual([...PICTURE]);
  expect(fetched).toHaveLength(1);
});

test("what is no picture is not shown, whatever it is said to be", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  await openChat(alice, bob);
  const code = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  await attach(bob, "drawing.svg", "image/svg+xml", code);
  await give(bob);
  const messages = alice.getByRole("list", { name: "Messages" });
  await expect(messages.getByRole("button", { name: "Download" })).toHaveCount(1);
  await expect(messages.getByRole("button", { name: "Show" })).toHaveCount(0);
  await attach(bob, "drawing.png", "image/png", code);
  await give(bob);
  await messages.getByRole("button", { name: "Show" }).click();
  await expect(messages).toContainText("This is not a picture");
  await expect(messages.getByRole("img")).toHaveCount(0);
});

/** As if `name` were dropped on the page or pasted into the message. */
function bring(page: Page, event: "drop" | "paste", name: string): Promise<void> {
  return page.getByLabel("Message", { exact: true }).evaluate(
    (field, { event, name }) => {
      const files = new DataTransfer();
      files.items.add(new File(["hello"], name, { type: "text/plain" }));
      const how = { bubbles: true, cancelable: true };
      field.dispatchEvent(
        event === "paste"
          ? new ClipboardEvent(event, { ...how, clipboardData: files })
          : new DragEvent(event, { ...how, dataTransfer: files }),
      );
    },
    { event, name },
  );
}

test("files wait beside the message until it is sent, and can be taken back", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  await openChat(alice, bob);
  const uploads: string[] = [];
  bob.on("request", (request) => {
    if (request.method() === "POST") uploads.push(request.url());
  });
  await bring(bob, "drop", "dropped.txt");
  await bring(bob, "paste", "pasted.txt");
  await attach(bob, "picked.png", "image/png", PICTURE);
  const waiting = bob.getByRole("list", { name: "Attached" });
  await expect(waiting.getByRole("listitem")).toHaveCount(3);
  await waiting.getByRole("button", { name: "Take pasted.txt back" }).click();
  await expect(waiting).not.toContainText("pasted.txt");
  // Closing the chat keeps them.
  await bob.getByRole("button", { name: "Close" }).click();
  await openChat(bob);
  await expect(waiting.getByRole("listitem")).toHaveCount(2);
  expect(uploads).toEqual([]);

  await bob.getByLabel("Message", { exact: true }).fill("here they are");
  await bob.keyboard.press("Enter");
  const messages = alice.getByRole("list", { name: "Messages" });
  for (const words of ["here they are", "dropped.txt", "picked.png"]) await expect(messages).toContainText(words);
  await expect(messages).not.toContainText("pasted.txt");
  await expect(waiting).toHaveCount(0);
  expect(uploads).toHaveLength(2);
});

test("files arrive in the order in which they were attached", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  await openChat(alice, bob);
  await attach(bob, "first and large.bin", "", new Uint8Array(900_000));
  await bring(bob, "drop", "second.txt");
  await attach(bob, "third.png", "image/png", PICTURE);
  await give(bob);
  const lines = alice.getByRole("list", { name: "Messages" }).getByRole("listitem");
  await expect(lines).toHaveCount(3);
  await expect(lines).toContainText(["first and large.bin", "second.txt", "third.png"]);
});

test("a file on its way can be called off, and one too large is not taken", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  await openChat(alice);
  await attach(alice, "large.bin", "", new Uint8Array(1_000_001));
  await expect(alice.getByText("large.bin is too large")).toBeVisible();
  await expect(alice.getByText("up to 1 MB")).toBeVisible();
  await expect(alice.getByRole("list", { name: "Attached" })).toHaveCount(0);

  await alice.route("**/files", (route) => (route.request().method() === "POST" ? undefined : route.continue()));
  await bring(alice, "drop", "slow.txt");
  await give(alice);
  const sending = alice.getByRole("group", { name: "Sending slow.txt" });
  await sending.getByRole("button", { name: "Cancel" }).click();
  await expect(sending).toHaveCount(0);
  await expect(alice.getByRole("list", { name: "Messages" })).not.toContainText("slow.txt");
});

test("a photo arrives upright and without where it was taken", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  const bob = await letIn(browser, alice, "Bob");
  await openChat(alice, bob);
  const photo = await bob.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 40, height: 20 });
    canvas.getContext("2d")!.fillRect(0, 0, 9, 9);
    const jpeg = await new Promise<Blob>((resolve) => canvas.toBlob((blob) => resolve(blob!), "image/jpeg"));
    const bytes = [...new Uint8Array(await jpeg.arrayBuffer())];
    const place = [..."GPS 41.0082"].map((character) => character.charCodeAt(0));
    const about = [69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0, ...place];
    return [...bytes.slice(0, 2), 0xff, 0xe1, 0, about.length + 2, ...about, ...bytes.slice(2)];
  });
  await attach(bob, "photo.jpg", "image/jpeg", Uint8Array.from(photo));
  await give(bob);
  const messages = alice.getByRole("list", { name: "Messages" });
  await messages.getByRole("button", { name: "Show" }).click();
  const picture = messages.getByRole("img", { name: "photo.jpg" });
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight])).toEqual([20, 40]);
  const came = await picture.evaluate(async (image: HTMLImageElement) => {
    const response = await new Promise<string>((resolve) => {
      const request = new XMLHttpRequest();
      request.open("GET", image.src);
      request.overrideMimeType("text/plain; charset=x-user-defined");
      request.onloadend = () => resolve(request.responseText);
      request.send();
    });
    return response;
  });
  expect(came).not.toContain("GPS");
});

test("a file that is gone says so, and a server that takes none has no button for it", async ({ browser }) => {
  const alice = await openRoom(browser, "Alice", "Direct");
  await openChat(alice);
  await attach(alice, "a.txt", "text/plain", new Uint8Array(3));
  await give(alice);
  const messages = alice.getByRole("list", { name: "Messages" });
  await alice.route("**/files/*", (route) => route.fulfill({ status: 404 }));
  await messages.getByRole("button", { name: "Download" }).click();
  await expect(messages).toContainText("This file is no longer there.");

  const bob = await open(browser, "Bob", appUrl);
  await bob.route("**/files", (route) => route.fulfill({ status: 502 }));
  await bob.getByRole("button", { name: "Open the room" }).click();
  await openChat(bob);
  await expect(bob.getByLabel("Message", { exact: true })).toBeVisible();
  await expect(bob.getByLabel("Attach a file")).toHaveCount(0);
});
