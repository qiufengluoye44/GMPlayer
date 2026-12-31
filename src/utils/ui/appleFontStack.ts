/**
 * Apple-first UI font stack: San Francisco for Latin/Greek/Cyrillic, PingFang
 * for Chinese. SF Pro's webfont is subsetted to non-CJK scripts, so Chinese
 * characters automatically fall through to the next family (PingFang SC).
 * Keep this in sync with `--font-family-ui` in `src/style/global.scss`.
 */
export const APPLE_FONT_STACK =
  '"SF Pro Text", "SF Pro Display", -apple-system, BlinkMacSystemFont, "PingFang SC", "PingFang TC", "PingFang HK", "HarmonyOS Sans SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
