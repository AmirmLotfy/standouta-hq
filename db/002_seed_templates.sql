set search_path to hq, public;
insert into contract_templates (name, language, body) select 'Services agreement', 'en', $T$# Services Agreement

This agreement is made on {{date}} between:

## 1. The parties
Frameless, a company registered in the Arab Republic of Egypt and the owner of the Standouta brand ("Standouta"), and
{{client_name}}, {{client_address}} ("the Client"), represented by {{client_rep}}.

## 2. Scope of work
Standouta will deliver the following:
{{scope}}

Anything not listed above is out of scope and will be quoted separately.

## 3. Timeline
Work starts on {{start_date}} and is expected to take {{duration}}, provided the Client supplies content, access and approvals on time.

## 4. Fees and payment
The total fee is {{total}}. Payment terms: {{payment_terms}}. Invoices are due within 7 days of issue.

## 5. Revisions and approvals
Each deliverable includes two rounds of revisions. The Client will review and respond within 3 working days.

## 6. Ownership
On full payment, the Client owns the final deliverables. Standouta may show the work in its portfolio unless the Client asks otherwise in writing.

## 7. Confidentiality
Both parties keep each other's non-public information confidential during and after this agreement.

## 8. Ending the agreement
Either party may end this agreement with 14 days' written notice. Work completed up to that date is paid for.

## 9. Governing law
This agreement is governed by the laws agreed between the parties in writing.

## Signatures
For Frameless (Standouta): ______________________   Date: __________

For {{client_name}}: ______________________   Date: __________$T$
where not exists (select 1 from contract_templates where name = 'Services agreement' and language = 'en');

insert into contract_templates (name, language, body) select 'اتفاقية تقديم خدمات', 'ar', $T$# اتفاقية تقديم خدمات

أُبرمت هذه الاتفاقية بتاريخ {{date}} بين كل من:

## ١. الأطراف
شركة فريملس، المسجلة في جمهورية مصر العربية والمالكة لعلامة ستاندأوتا ("ستاندأوتا")، و
{{client_name}}، {{client_address}} ("العميل")، ويمثلها {{client_rep}}.

## ٢. نطاق العمل
تلتزم ستاندأوتا بتقديم ما يلي:
{{scope}}

وأي عمل غير مذكور أعلاه يخرج عن نطاق هذه الاتفاقية ويُسعَّر بشكل منفصل.

## ٣. المدة
يبدأ العمل في {{start_date}} ويستغرق نحو {{duration}}، على أن يوفّر العميل المحتوى والصلاحيات والموافقات في وقتها.

## ٤. الأتعاب والدفع
إجمالي الأتعاب {{total}}. شروط الدفع: {{payment_terms}}. تُسدَّد الفواتير خلال ٧ أيام من تاريخ إصدارها.

## ٥. التعديلات والموافقات
يشمل كل مُخرَج جولتين من التعديلات، ويلتزم العميل بالرد خلال ٣ أيام عمل.

## ٦. الملكية
تنتقل ملكية المخرجات النهائية إلى العميل عند سداد كامل المبلغ، ويحق لستاندأوتا عرض العمل ضمن أعمالها ما لم يطلب العميل غير ذلك كتابيًا.

## ٧. السرية
يلتزم الطرفان بالحفاظ على سرية المعلومات غير المعلنة للطرف الآخر أثناء الاتفاقية وبعدها.

## ٨. إنهاء الاتفاقية
يحق لأي طرف إنهاء الاتفاقية بإشعار كتابي قبل ١٤ يومًا، مع سداد قيمة ما تم إنجازه حتى تاريخ الإنهاء.

## ٩. القانون الحاكم
يخضع هذا العقد للقانون الذي يتفق عليه الطرفان كتابيًا.

## التوقيعات
عن فريملس (ستاندأوتا): ______________________   التاريخ: __________

عن {{client_name}}: ______________________   التاريخ: __________$T$
where not exists (select 1 from contract_templates where language = 'ar');
