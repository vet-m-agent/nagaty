package com.nagaty7.app;

// اختبار على الـJVM للمنطق النقي بس (مش محتاج جهاز أندرويد):
// مين مسموح له يطلب مايك/كاميرا، وإيه الـresources اللي بنسمح بها.
public class MainActivityTest {
  static int pass = 0;
  static int fail = 0;

  static void eq(String name, boolean got, boolean want) {
    if (got == want) { pass++; System.out.println("PASS " + name + " => " + got); }
    else { fail++; System.out.println("FAIL " + name + " => got " + got + " want " + want); }
  }

  static void eqLen(String name, String[] got, int want) {
    int n = got == null ? -1 : got.length;
    if (n == want) { pass++; System.out.println("PASS " + name + " => len " + n); }
    else { fail++; System.out.println("FAIL " + name + " => len " + n + " want " + want); }
  }

  public static void main(String[] a) {
    String H = "vet-m-agent.github.io";
    eq("origin بلا مسار", MainActivity.isTrustedOrigin("https", H, -1, null), true);
    eq("origin بمسار فاضي", MainActivity.isTrustedOrigin("https", H, -1, ""), true);
    eq("origin بشرطة", MainActivity.isTrustedOrigin("https", H, -1, "/"), true);
    eq("host بحروف كابيتال", MainActivity.isTrustedOrigin("https", "VET-M-AGENT.GITHUB.IO", -1, ""), true);
    eq("origin بمسار /nagaty/ (مش origin)", MainActivity.isTrustedOrigin("https", H, -1, "/nagaty/"), false);
    eq("http مش https", MainActivity.isTrustedOrigin("http", H, -1, ""), false);
    eq("دومين متشابه", MainActivity.isTrustedOrigin("https", H + ".evil.com", -1, ""), false);
    eq("دومين تاني", MainActivity.isTrustedOrigin("https", "evil.com", -1, ""), false);
    eq("بورت غريب", MainActivity.isTrustedOrigin("https", H, 8443, ""), false);
    eq("scheme فاضي", MainActivity.isTrustedOrigin(null, H, -1, null), false);
    eq("host فاضي", MainActivity.isTrustedOrigin("https", null, -1, null), false);

    String AUDIO = "android.webkit.resource.AUDIO_CAPTURE";
    String VIDEO = "android.webkit.resource.VIDEO_CAPTURE";
    eqLen("مايك بس", MainActivity.allowedResources(new String[] { AUDIO }), 1);
    eqLen("مايك + كاميرا", MainActivity.allowedResources(new String[] { AUDIO, VIDEO }), 2);
    eqLen("فيه MIDI معاهم => رفض الكل", MainActivity.allowedResources(new String[] { AUDIO, "android.webkit.resource.MIDI_SYSEX" }), -1);
    eqLen("طلب فاضي", MainActivity.allowedResources(new String[] {}), -1);
    eqLen("طلب null", MainActivity.allowedResources(null), -1);

    // سيناريو الرفض ثم الطلب التاني: القرار بيتحسب من الأول كل مرة، مفيش حالة عالقة
    boolean first = MainActivity.isTrustedOrigin("https", "evil.com", -1, "");
    boolean second = MainActivity.isTrustedOrigin("https", H, -1, "");
    eq("طلب من دومين غريب مرفوض", first, false);
    eq("الطلب التاني من الدومين الصح مقبول", second, true);

    System.out.println("---- pass=" + pass + " fail=" + fail);
    if (fail > 0) System.exit(1);
  }
}
