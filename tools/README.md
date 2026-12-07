# tools

- `ui-gate.mjs` — بوابة الرفع: إيموجي في نص الصفحة + إيموجي في سترنجات الـJS + أرقام لاتينية. exit 1 لو فيه مخالفة.
  - `node tools/ui-gate.mjs` يفحص الموقع الحقيقي.
  - `node tools/ui-gate.mjs --local .` يفحص ملفات الريبو (ده اللي بيتشغّل قبل كل push وفي الـAction).
  - `--only numoo,domino` لتطبيق أو أكتر، `--json out.json` لحفظ النتيجة.
- `emoji-audit.mjs` — عدّاد مفصّل بنفس المنطق، بيطبع أمثلة لكل صفحة.
- `icon-audit.mjs` — فحص أيقونات التطبيقات في الهَب + تراكب شريط المشاركة في لودو (بيحتاج كروم).
- `ui-gate.workflow.yml` — ملف الـGitHub Action جاهز. مكانه الصح `.github/workflows/ui-gate.yml`، بس التوكن الحالي مالوش `workflow` scope فجيت هب بيرفض الرفع. أول ما يتوفر توكن بالصلاحية: `mkdir -p .github/workflows && git mv tools/ui-gate.workflow.yml .github/workflows/ui-gate.yml` وبعدها push.

## البوابة قبل الرفع (hook محلي)
`.githooks/pre-push` بيشغّل `node tools/ui-gate.mjs --local .` قبل أي push، وأي exit 1 يرفض الرفع.
لتفعيله على أي نسخة من الريبو: `git config core.hooksPath .githooks`
للتجاوز في حالة استثنائية فقط: `git push --no-verify`
