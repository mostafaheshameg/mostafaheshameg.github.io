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

## بناء الفهرس — أين تُقرأ الأقسام
- `build_search.js` بيقرا `cat_fix.json` (قواعد على العنوان، أول تطابق بيفوز) وبعدها `id_cat.json`.
- **`id_cat.json` آخر كلمة في البناء**: بيُقرا بعد كل القواعد التخمينية (`contentFirst`, `kidsStrict`, `sports strict`) لأن دول تخمين من الاسم، والملف ده قرار على الصف نفسه. شيله = ٤٬٢٥٥ صف بيرجعوا لأقسام غلط (٢٬١٩٦ لعبة رجعوا «أخرى»، ١٧٤٢ هاردوير رجعوا أزياء).
- ترتيب الدورة: `apply_cfix` (لو في ملف قسم جديد) → `pack_chunks`/`pack_dsc` → `node tools/build_search.js --write` → `apps/laqta/tools/build_search_v2.py` → `python3 tools/unify_cats.py --apply` (لازم MATCH True) → `publish.sh`.
- `apply_cfix.py` بياخد `[{id,c}]` أو `{rows:[{id,c}]}`. ملفات الـpipeline بتيجي `{id,from,to}` فحوّل `to` → `c` قبل التطبيق.
