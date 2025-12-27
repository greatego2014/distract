from playwright.sync_api import sync_playwright

def verify_popup():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context()
        page = context.new_page()

        # Console logging
        page.on("console", lambda msg: print(f"PAGE CONSOLE: {msg.text}"))
        page.on("pageerror", lambda err: print(f"PAGE ERROR: {err}"))

        # Mock window.browser API
        page.add_init_script("""
            window.browser = {
                storage: {
                    local: {
                        get: async (keys) => {
                            console.log("Storage get:", keys);
                            return {
                                blockedSites: [
                                    {
                                        id: "1",
                                        name: "Test Site",
                                        enabled: true,
                                        unlockMethod: "timer",
                                        unlockDuration: 30,
                                        challengeSettings: { duration: 30 },
                                        rules: [{ pattern: "example.com", allow: false }],
                                        scheduleId: "s1",
                                        pauseUntil: null,
                                        autoRelockAfter: 3
                                    }
                                ],
                                stats: [],
                                settings: {
                                    statsEnabled: true,
                                    logsEnabled: true,
                                    maxLogEntries: 100,
                                    globalStrictMode: false,
                                    strictModeUntil: null
                                },
                                schedules: [
                                    {
                                        id: "s1",
                                        name: "Work Hours",
                                        enabled: true,
                                        days: [1, 2, 3, 4, 5],
                                        startTime: "09:00",
                                        endTime: "17:00",
                                        strictMode: false
                                    }
                                ]
                            };
                        },
                        set: async (items) => {
                            console.log("Storage set:", items);
                        },
                        onChanged: { addListener: () => {} }
                    }
                },
                runtime: {
                    sendMessage: async (msg) => {
                         console.log("Runtime message:", msg);
                         if (msg.type === "GET_CURRENT_TAB_URL") return { url: "https://example.com", domain: "example.com" };
                         return {};
                    },
                    onMessage: { addListener: () => {}, removeListener: () => {} }
                },
                tabs: {
                    query: async () => [{url: "https://example.com"}]
                }
            };
            window.chrome = window.browser;
        """)

        try:
            page.goto("http://localhost:3000/popup.html")

            # Wait for any text content to confirm load or failure
            page.wait_for_timeout(2000)

            page.screenshot(path="/home/jules/verification/popup_debug.png")
            print("Debug screenshot taken")

            page.wait_for_selector("text=distracted", timeout=5000)

            # Take screenshot of Main View
            page.screenshot(path="/home/jules/verification/popup_main.png")
            print("Main view screenshot taken")

            buttons = page.locator(".flex.items-center.gap-1 button")
            if buttons.count() > 0:
                buttons.nth(0).click() # Schedules

                page.wait_for_timeout(500)
                page.screenshot(path="/home/jules/verification/popup_schedules.png")
                print("Schedules view screenshot taken")

                # Click Add Schedule
                page.get_by_text("Create Schedule").click()
                page.wait_for_timeout(500)
                page.screenshot(path="/home/jules/verification/popup_schedule_form.png")
                print("Schedule form screenshot taken")
            else:
                print("Buttons not found")

        except Exception as e:
            print(f"Test failed: {e}")
            page.screenshot(path="/home/jules/verification/popup_failure.png")

        browser.close()

if __name__ == "__main__":
    verify_popup()
