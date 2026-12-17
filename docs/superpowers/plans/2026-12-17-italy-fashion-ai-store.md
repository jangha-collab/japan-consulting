# 이태리 패션 AI 1인 판매 시스템 실행 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 위탁/드롭쉬핑으로 이태리 브랜드 상품(10~30만원대)을 인스타·SNS에서 팔 수 있도록, 상품 등록부터 주문·발주·CS까지 AI 보조 운영 체계를 무료 도구로 구축한다.

**Architecture:** 구글시트(또는 Notion)를 상품·주문 단일 DB로 두고, Claude가 상품 상세·캡션·발주 메일·CS 답변 초안을 만든다. 사람이 승인해 게시·발송한다. 주문이 늘면 자체 주문페이지(B)로 이전한다.

**Tech Stack:** 구글시트 또는 Notion(무료 플랜), Claude, 인스타그램/카카오톡 채널, PG 결제링크(사업자 등록 후 선택, 수수료 확인 필요). 자동화(Make/n8n)는 사용자가 처음이므로 1단계에서는 쓰지 않고 수동+복사 방식으로 시작한다.

**Spec:** `docs/superpowers/specs/2026-12-17-italy-fashion-ai-store-design.md`

## Global Constraints

- 모든 문서와 응답은 한글. 문서·PPT의 글꼴은 Noto Sans KR.
- 근거 없는 수치(환율, 관세율, 수수료, 마진)는 임의로 넣지 않고 **"확인 필요"**로 눈에 띄게 표시한다.
- 월 예산 없음: 1단계는 무료 도구만 사용한다.
- 사업자등록과 통신판매업 신고 전에는 결제를 받거나 판매 개시를 하지 않는다. 게시글은 준비·검증용으로만 쓴다.
- 사용자는 자동화 도구 초보: 단계마다 클릭 단위로 안내한다.
- 위탁 구조: 재고를 보유하지 않는다.

## Review Focus

- 사이즈 환산 오류(이태리 사이즈→한국 사이즈): 잘못된 환산은 교환·반품으로 이어진다. 환산표는 브랜드 공식 표만 사용한다.
- 공급처 품절·가격 변경: 주문 후 품절이면 환불 안내를 즉시 만들 수 있어야 한다.
- 개인통관고유부호 누락 또는 오기: 발주 전 형식 검증으로 걸러야 한다.
- AI가 지어낸 소재·원산지·정품 문구: 상세에는 브랜드 제공 정보만 쓰고, 나머지는 "확인 필요"로 남긴다.
- 해외 발송 반품 규정 불명확: 고객 안내문에 배송 기간·반품 조건이 빠지면 안 된다.

---

### Task 1: 사업·법무 선결 요건 정리 (Phase 0-A)

**Files:**
- Create: `docs/business/00-checklist.md`

**Interfaces:**
- Produces: 체크리스트의 각 항목 상태(완료/진행/확인 필요). Task 5(결제링크)와 Task 8(오픈)이 이를 확인한다.

- [ ] **Step 1:** `00-checklist.md`에 항목을 만든다: 사업자등록(개인), 통신판매업 신고(구매안전서비스 이용확인증 필요 여부 확인 필요), 개인통관고유부호 수집 절차, 관부가세·소액면세 기준(확인 필요), 청약철회/반품 정책, 브랜드와의 위탁 계약서 조건.
- [ ] **Step 2:** 각 항목에 "확인할 곳"(국세청 홈택스, 정부24, 관세청 유니패스, 브랜드 담당자)과 "확인 필요" 표시를 적는다. 근거 없이 수치는 채우지 않는다.
- [ ] **Step 3:** 사용자가 홈택스에서 사업자등록을 신청하고 상태를 체크리스트에 기록한다. 완료되면 "사업자등록번호 보유"로 표시한다.
- [ ] **Step 4: Commit** `git add docs/business/00-checklist.md && git commit -m "add business prerequisites checklist"`

### Task 2: 브랜드 위탁 조건 확정 (Phase 0-B)

**Files:**
- Create: `docs/business/01-supplier-terms.md`

**Interfaces:**
- Consumes: Task 1의 위탁 계약서 조건 항목.
- Produces: 공급처 조건표(최소주문, 발송 리드타임, 도매가 통화, 반품·교환 책임, 이미지 사용권, 정품 증빙). Task 3과 Task 6이 사용한다.

- [ ] **Step 1:** `01-supplier-terms.md`에 위 6개 항목을 표로 만들고 값은 모두 "확인 필요"로 둔다.
- [ ] **Step 2:** 브랜드에 보낼 영문 질문 메일 초안을 Claude로 작성한다. 사용자가 읽고 직접 발송한다.
- [ ] **Step 3:** 답변을 받으면 표를 채운다. 근거(메일 날짜·첨부)를 같은 줄에 적는다.
- [ ] **Step 4: Commit** `git commit -am "record supplier terms"` (파일 경로를 명시해서 add).

### Task 3: 상품·주문 DB 구조 확정 (Phase 0-C)

**Files:**
- Create: `docs/data/schema.md`, 구글시트 "상품" "주문" "고객문의" 3개 탭

**Interfaces:**
- Consumes: Task 2의 공급처 조건표.
- Produces: 탭별 컬럼 정의. 상품: `상품ID, 브랜드, 공급처상품코드, 공급가EUR, 환율(확인 필요), 예상관부가세(확인 필요), 배송비(확인 필요), 판매가, 마진율, 사이즈표, 한글상품명, 한글상세, 캡션, 상태(초안/승인/게시/품절)`. 주문: `주문ID, 상품ID, 사이즈, 고객명, 연락처, 개인통관고유부호, 주소, 결제상태, 발주상태, 운송장, 비고`. Task 4~7이 이 컬럼명을 그대로 쓴다.

- [ ] **Step 1:** `schema.md`에 위 컬럼 정의를 적는다.
- [ ] **Step 2:** 구글시트에 3개 탭과 헤더를 만든다. 판매가 = (공급가EUR × 환율 + 배송비 + 예상관부가세) ÷ (1 − 마진율 − 수수료율) 수식을 넣고, 환율·수수료율·관부가세 셀은 "확인 필요"로 칠한다.
- [ ] **Step 3:** 검증: 샘플 상품 3건을 계산기로 수기 계산해 시트 판매가와 일치하는지 확인한다.
- [ ] **Step 4: Commit** `git add docs/data/schema.md && git commit -m "define sheet schema"`

### Task 4: AI 상품 등록 절차 (Phase 1-A)

**Files:**
- Create: `docs/prompts/product-listing.md`

**Interfaces:**
- Consumes: Task 3의 상품 탭 컬럼.
- Produces: Claude에 붙여넣는 프롬프트 템플릿 하나. 입력은 브랜드 제공 상품정보와 사이즈표, 출력은 `한글상품명 / 한글상세 / 캡션 / 해시태그 / 확인 필요 목록` 5개 블록.

- [ ] **Step 1:** 프롬프트 템플릿을 작성한다. 규칙: 브랜드 제공 정보만 사용하고, 소재·원산지·정품 관련 문구는 입력에 없으면 "확인 필요"로 출력한다.
- [ ] **Step 2:** 브랜드 상품 1개로 실행하고, 출력의 "확인 필요 목록"이 비어 있지 않은지(지어낸 정보 없음) 눈으로 확인한다.
- [ ] **Step 3:** 사람이 수정한 결과를 시트 상품 탭에 넣고 상태를 "승인"으로 바꾼다. 상품 5~10개 반복한다.
- [ ] **Step 4: Commit** `git add docs/prompts/product-listing.md && git commit -m "add listing prompt"`

### Task 5: 인스타 게시와 결제링크 (Phase 1-B)

**Files:**
- Create: `docs/ops/sales-flow.md`

**Interfaces:**
- Consumes: Task 1의 사업자등록·통신판매업 상태, Task 4의 승인된 상품.
- Produces: 게시→문의→결제링크→주문 적재 절차서. Task 6이 주문 탭의 발주상태를 사용한다.

- [ ] **Step 1:** 인스타 비즈니스 계정 전환과 프로필 링크(무료 링크 모음) 설정 방법을 `sales-flow.md`에 단계별로 적는다.
- [ ] **Step 2:** 결제링크: 통신판매업 신고 완료 전에는 "준비 상태"로만 두고, 완료 후 PG를 선택한다(수수료·정산 주기 확인 필요).
- [ ] **Step 3:** 주문 접수 템플릿(고객이 DM으로 사이즈·개통부호·주소를 보내는 양식)을 만들고, 고객 안내문에 배송 기간·반품 조건을 반드시 넣는다.
- [ ] **Step 4:** 검증: 가족·지인 테스트 주문 1건을 주문 탭에 수기로 적재해 컬럼 누락이 없는지 확인한다.
- [ ] **Step 5: Commit** `git add docs/ops/sales-flow.md && git commit -m "add sales flow"`

### Task 6: 발주·CS 초안 자동화 (Phase 1-C)

**Files:**
- Create: `docs/prompts/purchase-order.md`, `docs/prompts/cs-reply.md`, `docs/ops/faq.md`

**Interfaces:**
- Consumes: Task 3의 주문 탭, Task 2의 공급처 조건표.
- Produces: 발주 메일 프롬프트(입력: 주문 한 행, 출력: 영문 발주 메일 초안)와 CS 답변 프롬프트(입력: 고객 문의+FAQ, 출력: 한글 답변 초안+사람 확인 필요 여부).

- [ ] **Step 1:** 발주 프롬프트에 개통부호 형식 검사(P+12자리 숫자, 확인 필요) 규칙을 넣는다. 형식이 틀리면 메일 대신 "고객에게 재확인 요청 문구"를 출력한다.
- [ ] **Step 2:** FAQ(사이즈, 배송 기간, 교환·반품, 관부가세)를 브랜드 조건표에서만 가져와 `faq.md`에 작성한다. 근거 없는 답은 "확인 필요".
- [ ] **Step 3:** 검증: 테스트 주문 1건으로 발주 메일 초안이 나오는지, 개통부호를 일부러 틀리면 재확인 문구가 나오는지 확인한다.
- [ ] **Step 4:** 품절 대응 문구(환불 안내)를 `cs-reply.md`에 포함하고 테스트한다.
- [ ] **Step 5: Commit** `git add docs/prompts docs/ops/faq.md && git commit -m "add order and cs prompts"`

### Task 7: 마케팅 콘텐츠 루틴 (Phase 2)

**Files:**
- Create: `docs/prompts/content-calendar.md`

**Interfaces:**
- Consumes: Task 4의 승인 상품 목록.
- Produces: 주간 게시 계획(릴스 스크립트, 캡션, 스토리) 프롬프트.

- [ ] **Step 1:** 주 3회 게시를 기본으로 하는 캘린더 프롬프트를 작성한다(횟수는 사용자가 조정).
- [ ] **Step 2:** 2주 운영하며 문의 수와 전환을 시트에 직접 기록한다. 목표 수치는 근거가 없으므로 정하지 않는다.
- [ ] **Step 3: Commit** `git add docs/prompts/content-calendar.md && git commit -m "add content calendar prompt"`

### Task 8: 오픈 점검 및 B 확장 판단 (Phase 3 게이트)

**Files:**
- Modify: `docs/business/00-checklist.md`

**Interfaces:**
- Consumes: Task 1~7의 산출물.

- [ ] **Step 1:** 오픈 점검: 체크리스트 전 항목이 완료인지 확인한다. "확인 필요"가 남은 항목은 판매 개시를 보류한다.
- [ ] **Step 2:** 수작업 시간(주문당 처리 시간)을 2주간 기록하고, 사용자가 부담스럽다고 판단하면 별도 브레인스토밍으로 B(자체 주문페이지)를 설계한다. 임계 수치는 사용자가 정한다.
- [ ] **Step 3: Commit** `git commit -am "update checklist after launch review"`
