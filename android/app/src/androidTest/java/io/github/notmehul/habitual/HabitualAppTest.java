package io.github.notmehul.habitual;

import static androidx.test.espresso.web.assertion.WebViewAssertions.webMatches;
import static androidx.test.espresso.web.sugar.Web.onWebView;
import static androidx.test.espresso.web.webdriver.DriverAtoms.findElement;
import static androidx.test.espresso.web.webdriver.DriverAtoms.getText;
import static androidx.test.espresso.web.webdriver.DriverAtoms.webClick;
import static org.hamcrest.Matchers.containsString;

import android.content.Context;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import androidx.test.espresso.web.webdriver.Locator;
import java.io.File;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Drives the real app (WebView + native plugins) on a device or emulator:
 * finishes the first run, then recreates the activity and checks the
 * document was persisted by the Filesystem-backed store.
 */
@RunWith(AndroidJUnit4.class)
public class HabitualAppTest {

    private static final long TIMEOUT_MS = 30_000;

    @Before
    public void clearData() {
        Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        deleteRecursively(new File(context.getFilesDir(), "habitual.json"));
    }

    @Test
    public void finishesTheFirstRunAndKeepsItAcrossRestarts() {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            waitForText(Locator.ID, "onboardQuestion", "Which parts of life");
            onWebView().withElement(findElement(Locator.ID, "startEmpty")).perform(webClick());
            onWebView().withElement(findElement(Locator.ID, "beginButton")).perform(webClick());
            waitForText(Locator.CSS_SELECTOR, ".empty-title", "Nothing to keep up yet");

            scenario.recreate();

            waitForText(Locator.CSS_SELECTOR, ".empty-title", "Nothing to keep up yet");
        }
    }

    @Test
    public void opensEveryTab() {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            waitForText(Locator.ID, "onboardQuestion", "Which parts of life");
            onWebView().withElement(findElement(Locator.CSS_SELECTOR, "[data-domain=kitchen]")).perform(webClick());
            onWebView().withElement(findElement(Locator.ID, "stepNext")).perform(webClick());
            onWebView().withElement(findElement(Locator.ID, "stepNext")).perform(webClick());
            onWebView().withElement(findElement(Locator.ID, "beginButton")).perform(webClick());
            for (String tab : new String[] { "tab-tasks", "tab-skills", "tab-profile", "tab-today" }) {
                waitForText(Locator.ID, tab, "");
                onWebView().withElement(findElement(Locator.ID, tab)).perform(webClick());
            }
            waitForText(Locator.CSS_SELECTOR, ".day-of", "150 XP");
        }
    }

    /** Polls until the element exists and its text contains `expected`. */
    private static void waitForText(Locator by, String selector, String expected) {
        long deadline = System.currentTimeMillis() + TIMEOUT_MS;
        AssertionError last = null;
        while (System.currentTimeMillis() < deadline) {
            try {
                onWebView().withElement(findElement(by, selector)).check(webMatches(getText(), containsString(expected)));
                return;
            } catch (RuntimeException | AssertionError e) {
                last = e instanceof AssertionError ? (AssertionError) e : new AssertionError(e);
                try {
                    Thread.sleep(250);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    throw new AssertionError(interrupted);
                }
            }
        }
        throw last != null ? last : new AssertionError("Timed out waiting for " + selector);
    }

    private static void deleteRecursively(File file) {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) deleteRecursively(child);
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }
}
