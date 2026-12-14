---
id: fsd-08
mang: fe-system-design
tang: sau
tags: [micro-frontend, module-federation, kien-truc, bundle, doc-lap-release]
lien-quan: [css-02, js-21, js-23, react-30, fsd-09]
cap-nhat: 2026-12-14
---

:::vi
# Release bị nghẽn vì năm team chung một SPA: có nên tách micro-frontend, ghép kiểu gì, và vì sao bản thử tải hai bản React
## Tình huống
Đề bài: một sàn thương mại điện tử có một SPA React duy nhất. Năm team (tìm kiếm, trang sản phẩm, giỏ hàng và checkout, tài khoản, khuyến mãi) cùng sửa một repo và release chung mỗi tuần một lần. Một team làm xong vẫn phải chờ team khác sửa lỗi thì mới lên production được, và pipeline CI chạy khoảng 40 phút mỗi lần {e10}.

Kiến trúc sư đề xuất chuyển sang [[Micro-frontend]]. Team checkout đã làm thử một bản bằng [[Module Federation]]: trang chủ tải hai bản React, LCP trang chủ xấu đi, và thỉnh thoảng nút của team khuyến mãi mang style của team checkout.
## Câu hỏi
Có nên chuyển sang micro-frontend không? Nếu có thì ghép kiểu nào, chia theo tiêu chí gì, và sửa những lỗi của bản thử ra sao?
## Sơ đồ
Cây quyết định trước khi tách:

```mermaid
flowchart TD
  Q1{"Nhiều team bị nghẽn release vì phải deploy chung?"} -->|"Không"| ONE["Một ứng dụng, chia module, cache build"]
  Q1 -->|"Có"| Q2{"Chia được theo vùng nghiệp vụ, ít state chung trên một màn hình?"}
  Q2 -->|"Không"| ONE
  Q2 -->|"Có"| Q3{"Cần cô lập mạnh, kể cả công nghệ khác nhau?"}
  Q3 -->|"Có"| IF["Iframe hoặc ghép ở server theo route"]
  Q3 -->|"Không"| RT["Ghép lúc chạy bằng JavaScript, ví dụ Module Federation"]
  RT --> GOV["Bắt buộc: React dùng chung một bản, design system chung, hợp đồng sự kiện, ngân sách bundle"]
```

Shell giữ route và phần dùng chung, mỗi team deploy remote của mình độc lập:

```mermaid
flowchart LR
  SHELL["Shell: route, layout, đăng nhập"] -->|"/search"| R1["Remote tìm kiếm"]
  SHELL -->|"/p/:id"| R2["Remote sản phẩm"]
  SHELL -->|"/checkout"| R3["Remote checkout"]
  SCOPE["Share scope: react, react-dom singleton"] -.-> R1
  SCOPE -.-> R2
  SCOPE -.-> R3
  R2 -->|"custom event: đã thêm vào giỏ"| R3
```
## Cách xử lý
**1. Làm rõ vấn đề thật.** Micro-frontend được định nghĩa là kiểu kiến trúc trong đó các ứng dụng frontend giao hàng độc lập (independently deliverable) được ghép thành một tổng thể {e1}. Vậy câu hỏi đầu tiên là: nghẽn ở đâu? Nếu nghẽn vì các team phải chờ nhau để release, đó là vấn đề tổ chức mà micro-frontend nhắm tới. Nếu nghẽn chỉ vì build chậm, giải bằng chia module, chạy task bị ảnh hưởng và cache build sẽ rẻ hơn nhiều; đây là nhận định thiết kế {e11}. Hỏi thêm: các vùng có tách được theo nghiệp vụ không, có màn hình nào mà hai team chia nhau state chặt không, có yêu cầu nào về công nghệ khác nhau không. Với đề này: năm team, nghẽn thật vì release chung, các vùng tách được theo trang.

**2. Phương án ghép.** Bài của Cam Jackson trên martinfowler.com nêu các cách:

- **Ghép lúc build**: mỗi phần là một package, container cài và bundle chung. Cách này buộc phải biên dịch và release lại mọi micro-frontend để release một thay đổi ở bất kỳ phần nào, và tác giả khuyên mạnh không làm {e1}.
- **Iframe**: cô lập style và biến toàn cục tốt, nhưng làm routing, history, deep link phức tạp hơn và khó responsive {e1}.
- **Ghép lúc chạy bằng JavaScript**: mỗi phần nạp bằng thẻ `script` và lộ một hàm làm điểm vào, container quyết định mount phần nào; tác giả gọi đây là cách linh hoạt nhất và được các team dùng nhiều nhất {e1}.
- **Công cụ**: với Module Federation, nhiều build riêng tạo thành một ứng dụng, mỗi build có thể lộ và dùng code của build khác {e2}. Import map là một object JSON cho phép điều khiển cách trình duyệt phân giải tên module khi import, nên shell có thể trỏ tên module của từng phần sang URL bản đã deploy; tính năng này có ở mọi trình duyệt lớn từ tháng 3/2023 {e4}.

**3. Quyết định.** Ghép lúc chạy bằng Module Federation, chia theo trang nghiệp vụ, mỗi trang do một team sở hữu từ đầu tới cuối. Bài viết khuyên tổ chức team theo lát dọc của chức năng nghiệp vụ thay vì theo năng lực kỹ thuật, và cách dễ nhất là mỗi micro-frontend là một trang {e1}. Mỗi micro-frontend có pipeline riêng để build, test và deploy tới production mà không phải để ý trạng thái của codebase khác {e1}. Shell giữ route, layout và đăng nhập. Giao tiếp giữa các phần càng ít càng tốt, vì nó hay đưa coupling trở lại; khi cần thì dùng custom event, truyền callback và dữ liệu từ container xuống, hoặc dùng URL {e1}.

**4. Sửa lỗi của bản thử: đo, khoanh vùng, sửa.**

- **Hai bản React.** Đo bằng [[Bundle analyzer]] cho từng remote. Bài viết đã cảnh báo: nếu mỗi micro-frontend mang bản React riêng thì người dùng phải tải React n lần {e1}. Với Module Federation, một share scope có thể giữ nhiều phiên bản cùng lúc, và consumer nhận bản cao nhất thỏa `requiredVersion` của nó; hai build cần hai major khác nhau vẫn chạy được, đổi lại phải tải cả hai {e3}. Sửa: khai `react` và `react-dom` là `singleton: true` cùng `requiredVersion` thống nhất. Tài liệu webpack nói `singleton` chỉ cho một phiên bản trong share scope, vì React và react-dom có state nội bộ toàn cục nên phải chỉ có một instance chạy {e3}.
- **Style lẫn nhau.** CSS vốn toàn cục và cascade; hai team cùng viết selector `h2` với màu khác nhau thì một bên sẽ thất vọng {e1}. Sửa: CSS theo module hoặc tiền tố theo team, token chung từ design system, và có thể dùng `@layer` để sắp thứ tự ưu tiên {e11}.
- **LCP xấu đi.** Shell tải `remoteEntry.js` xong mới biết cần chunk nào của remote, thành chuỗi tải nối đuôi; preload entry của remote cần cho route đầu. Đây là giả thuyết cần xác nhận bằng Performance panel {e11}.

**5. Kiểm chứng.** Analyzer chỉ còn một bản React. LCP p75 theo route trở lại mức trước khi tách. Test hồi quy giao diện không còn lẫn style. Chỉ số quan trọng nhất là mục tiêu ban đầu: một team deploy remote của mình mà không team nào khác phải release, và số lần deploy mỗi tuần của từng team tăng lên {e11}.
## Bẫy: cách sửa hiển nhiên mà sai
**Ghép lúc build rồi gọi là micro-frontend.** Mỗi team publish một package, shell cài và build chung. Trông gọn, nhưng mọi thay đổi lại buộc build và release toàn bộ, đúng kiểu release đồng loạt mà bài viết khuyên mạnh không làm {e1}. Nghẽn release vẫn y nguyên, chỉ thêm độ phức tạp.

**Chia sẻ một store toàn cục cho mọi micro-frontend.** Để các phần "nói chuyện" được, team đưa một Redux store chung vào share scope. Bài viết nói nếu mỗi micro-frontend là một ứng dụng tự chứa thì mỗi phần nên có store riêng, và chia sẻ cấu trúc dữ liệu giữa các phần tạo ra rất nhiều coupling, giống chia sẻ database giữa các microservice {e1}.
## Đánh đổi
- **Kích thước tải.** Bundle build độc lập có thể nhân bản dependency chung {e1}. Externalise dependency chung thì lại tạo hợp đồng ngầm "mọi phần phải dùng đúng các phiên bản này", và một thay đổi phá vỡ có thể buộc một đợt nâng cấp phối hợp, release đồng loạt {e1}.
- **Môi trường dev khác production.** Chạy một micro-frontend độc lập lúc dev thì đơn giản, nhưng container lúc dev khác production nên lỗi có thể chỉ lộ sau deploy, nhất là style toàn cục {e1}.
- **Vận hành và quản trị.** Nhiều repo, công cụ, pipeline, server, domain hơn; cần đủ tự động hóa và cách giữ chất lượng, nhất quán giữa nhiều codebase {e1}.
- **Khi nào không nên.** Một hai team, vấn đề thật là build chậm, hoặc các phần chia nhau state chặt trên cùng màn hình; khi đó một ứng dụng chia module là đủ. Đây là nhận định thiết kế {e11}.
## Câu đào sâu
- **Remote sản phẩm nạp sau với React mới hơn bản shell đã nạp: nó có được bản mới không?** Không. Phiên bản đã nạp không bao giờ bị thay {e2}. Nếu module dùng chung đã được dùng thì bản mới được cung cấp bị bỏ qua mà không có cảnh báo {e2}. Với `singleton: true`, webpack giữ một instance và cảnh báo khi phiên bản được chọn không thỏa một consumer {e3}. Vì vậy cần chính sách nâng cấp chung cho dependency dùng chung.
- **Hai team thật sự cần hai major React khác nhau?** Bỏ `singleton` thì share scope giữ được nhiều phiên bản, mỗi consumer nhận bản cao nhất thỏa `requiredVersion`, đổi lại phải tải cả hai {e3}. Context và state của React không đi qua ranh giới giữa hai bản; đây là nhận định chưa kiểm bằng repro {e11}. Bài viết coi việc nâng cấp từng phần là một lợi ích, mỗi micro-frontend nâng cấp khi phù hợp thay vì dừng cả hệ thống {e1}.
- **Remote checkout lỗi hoặc không tải được?** Shell nạp remote bằng [[Dynamic import]], bọc trong [[Error Boundary]] và có fallback, để một remote hỏng không làm trắng cả trang; đây là thiết kế đề xuất {e11}. Remote deploy bản mới trong lúc người dùng còn mở shell cũ thì gặp [[Version skew]], nên giữ lại chunk cũ một thời gian {e11}.
- **Các micro-frontend giao tiếp thế nào?** Ít nhất có thể. Custom event giảm coupling trực tiếp nhưng khó xác định và ép hợp đồng giữa các phần; truyền callback và dữ liệu từ container xuống làm hợp đồng rõ hơn; URL cũng là một kênh giao tiếp {e1}.
- **Chuyển route giữa hai micro-frontend thì focus và tiêu đề trang sao?** Shell sở hữu route nên shell phải đặt tiêu đề trang và chuyển focus nhất quán sau mỗi lần chuyển, không để từng remote tự làm; đây là nhận định thiết kế {e11}.
## Trả lời mẫu 60 giây
Tôi hỏi trước nghẽn nằm ở đâu. Micro-frontend là để các ứng dụng frontend giao hàng độc lập {e1}, nên nó đáng giá khi nhiều team phải chờ nhau để release, còn nếu chỉ build chậm thì chia module và cache build rẻ hơn {e11}. Ở đây năm team nghẽn thật, nên tôi chọn ghép lúc chạy bằng Module Federation, chia theo trang nghiệp vụ, mỗi team một pipeline riêng {e1} {e2}. Tôi không ghép lúc build, vì như vậy vẫn phải release đồng loạt {e1}. Lỗi hai bản React của bản thử là do share scope giữ nhiều phiên bản; tôi khai React là singleton với requiredVersion thống nhất {e3}. Style lẫn nhau vì CSS toàn cục, nên dùng CSS theo module và token chung {e1}. Cái giá là bundle dễ phình, môi trường dev khác production, và nhiều pipeline phải quản trị {e1}.
:::

:::en
# Releases blocked because five teams share one SPA: should you split into micro-frontends, how to compose them, and why the pilot loads two copies of React
## Scenario
The setup: an e-commerce marketplace has a single React SPA. Five teams (search, product page, cart and checkout, account, promotions) all change one repo and release together once a week. A team that is done still has to wait for another team to fix its bugs before going to production, and the CI pipeline takes about 40 minutes per run {e10}.

The architect proposes moving to [[Micro-frontend]]s. The checkout team built a pilot with [[Module Federation]]: the home page loads two copies of React, home page LCP gets worse, and now and then the promotions team's button picks up the checkout team's styles.
## Question
Should you move to micro-frontends? If so, how do you compose them, how do you split them, and how do you fix the pilot's problems?
## Diagram
A decision tree before splitting:

```mermaid
flowchart TD
  Q1{"Are several teams blocked on releases because they deploy together?"} -->|"No"| ONE["One app, modular, with build caching"]
  Q1 -->|"Yes"| Q2{"Can it be split by business area, with little state shared on one screen?"}
  Q2 -->|"No"| ONE
  Q2 -->|"Yes"| Q3{"Need strong isolation, even different technologies?"}
  Q3 -->|"Yes"| IF["Iframes or server-side composition by route"]
  Q3 -->|"No"| RT["Run-time composition via JavaScript, e.g. Module Federation"]
  RT --> GOV["Required: one shared React, a shared design system, event contracts, bundle budgets"]
```

The shell owns routing and shared concerns, and each team deploys its remote independently:

```mermaid
flowchart LR
  SHELL["Shell: routing, layout, login"] -->|"/search"| R1["Search remote"]
  SHELL -->|"/p/:id"| R2["Product remote"]
  SHELL -->|"/checkout"| R3["Checkout remote"]
  SCOPE["Share scope: react, react-dom singleton"] -.-> R1
  SCOPE -.-> R2
  SCOPE -.-> R3
  R2 -->|"custom event: added to cart"| R3
```
## How to approach it
**1. Clarify the real problem.** Micro-frontends are defined as an architectural style where independently deliverable frontend applications are composed into a greater whole {e1}. So the first question is: where is the bottleneck? If teams are blocked waiting on each other to release, that is the organisational problem micro-frontends target. If the only issue is a slow build, splitting into modules, running only affected tasks and caching builds is far cheaper; this is a design observation {e11}. Also ask: can the areas be split by business function, does any screen have two teams sharing state tightly, and is there any requirement for different technologies. Here: five teams, a real release bottleneck, and areas that split cleanly by page.

**2. Composition options.** Cam Jackson's article on martinfowler.com lists the approaches:

- **Build-time integration**: each part is a package that the container installs and bundles together. This forces you to re-compile and release every micro-frontend to release a change to any one part, and the author recommends strongly against it {e1}.
- **Iframes**: good isolation of styling and global variables, but they make routing, history and deep-linking more complicated and make full responsiveness harder {e1}.
- **Run-time integration via JavaScript**: each part is loaded with a `script` tag and exposes a global function as its entry point, and the container decides which one to mount; the author calls this probably the most flexible approach and the one teams adopt most frequently {e1}.
- **Tools**: with Module Federation, multiple separate builds form a single application, and each build can expose and consume code from the others {e2}. An import map is a JSON object that controls how the browser resolves module specifiers when importing, so the shell can point each part's module name at the URL of its deployed build; the feature has been available across browsers since March 2023 {e4}.

**3. Decision.** Run-time composition with Module Federation, split by business page, each page owned end to end by one team. The article recommends forming teams around vertical slices of business functionality rather than technical capabilities, and the easy way is for each micro-frontend to be one page {e1}. Each micro-frontend has its own pipeline that builds, tests and deploys it to production with very little thought given to the state of other codebases {e1}. The shell owns routing, layout and login. Communication between parts should be kept as small as possible, because it tends to reintroduce coupling; when needed, use custom events, pass callbacks and data down from the container, or use the URL {e1}.

**4. Fix the pilot: measure, narrow down, fix.**

- **Two copies of React.** Measure with a [[Bundle analyzer]] per remote. The article already warns that if every micro-frontend includes its own copy of React, users download React n times {e1}. With Module Federation, a share scope can hold several versions at once, and a consumer gets the highest one that satisfies its `requiredVersion`; two builds needing different majors still work, at the cost of shipping both {e3}. The fix: declare `react` and `react-dom` with `singleton: true` and an agreed `requiredVersion`. The webpack docs say `singleton` allows only a single version in the share scope, because React and react-dom use global internal state, so only one instance must run {e3}.
- **Styles leaking.** CSS is inherently global and cascading; if two teams both write an `h2` selector with different colours, someone will be disappointed {e1}. The fix: CSS modules or per-team prefixes, shared tokens from the design system, and possibly `@layer` to order precedence {e11}.
- **Worse LCP.** The shell only learns which remote chunks it needs after `remoteEntry.js` loads, which creates a chain of sequential loads; preload the remote entry needed for the first route. This is a hypothesis to confirm in the Performance panel {e11}.

**5. Verify.** The analyzer shows a single copy of React. LCP p75 per route returns to its pre-split level. Visual regression tests no longer show leaked styles. The most important metric is the original goal: a team deploys its remote without any other team having to release, and each team's deploys per week go up {e11}.
## Trap: the obvious fix that is wrong
**Build-time integration labelled as micro-frontends.** Each team publishes a package, and the shell installs and builds them together. It looks tidy, but every change again forces a build and release of everything, exactly the lockstep release process the article recommends strongly against {e1}. The release bottleneck stays the same, with added complexity.

**Sharing one global store across all micro-frontends.** So the parts can "talk", the team puts a shared Redux store into the share scope. The article says that if each micro-frontend is a self-contained application, it makes sense for each to have its own store, and that sharing data structures between parts creates massive amounts of coupling, like sharing a database across microservices {e1}.
## Trade-offs
- **Payload size.** Independently built bundles can duplicate common dependencies {e1}. Externalising common dependencies creates an implicit contract that "we all must use these exact versions", and a breaking change can force a big coordinated upgrade and a lockstep release {e1}.
- **Dev differs from production.** Running one micro-frontend standalone in development is simpler, but a development container that behaves differently from production means bugs may only appear after deploy, especially global styles {e1}.
- **Operations and governance.** More repositories, tools, pipelines, servers and domains; you need enough automation and a way to keep quality and consistency across many codebases {e1}.
- **When not to.** One or two teams, a real problem that is just a slow build, or parts that share state tightly on the same screen; a modular single app is enough then. This is a design observation {e11}.
## Follow-up questions
- **The product remote loads later and ships a newer React than the shell already loaded: does it get the newer one?** No. An already-loaded version is never replaced {e2}. If a shared module has already been used, a newly provided one is ignored without a warning {e2}. With `singleton: true`, webpack keeps one instance and warns when the chosen version does not satisfy a consumer {e3}. That is why shared dependencies need a common upgrade policy.
- **Two teams really need two different React majors?** Drop `singleton` and the share scope can hold several versions, with each consumer getting the highest that satisfies its `requiredVersion`, at the cost of shipping both {e3}. React context and state do not cross the boundary between the two copies; this observation is not checked with a repro {e11}. The article treats incremental upgrades as a benefit: each micro-frontend upgrades when it makes sense instead of stopping the world {e1}.
- **The checkout remote errors or fails to load?** The shell loads remotes with a [[Dynamic import]], wrapped in an [[Error Boundary]] with a fallback, so one broken remote does not blank the whole page; this is a proposed design {e11}. If a remote deploys a new version while a user still has the old shell open, you hit [[Version skew]], so keep old chunks around for a while {e11}.
- **How do micro-frontends communicate?** As little as possible. Custom events reduce direct coupling but make the contract harder to determine and enforce; passing callbacks and data down from the container makes the contract more explicit; the URL is also a communication channel {e1}.
- **What about focus and page title when routing between two micro-frontends?** The shell owns routing, so the shell must set the page title and move focus consistently after each navigation, rather than leaving it to each remote; this is a design observation {e11}.
## 60-second model answer
I first ask where the bottleneck is. Micro-frontends exist so frontend applications can be delivered independently {e1}, so they pay off when several teams wait on each other to release, while a slow build is cheaper to fix with modules and build caching {e11}. Here five teams are truly blocked, so I pick run-time composition with Module Federation, split by business page, each team with its own pipeline {e1} {e2}. I avoid build-time integration because it still forces lockstep releases {e1}. The pilot's two copies of React come from a share scope holding several versions; I declare React as a singleton with an agreed requiredVersion {e3}. Styles leak because CSS is global, so I use CSS modules and shared tokens {e1}. The costs are bigger bundles, development that differs from production, and many more pipelines to govern {e1}.
:::

:::bang-chung
- id: e1
  loai: nguon
  url: https://martinfowler.com/articles/micro-frontends.html
  ghi-chu: "Bài Micro Frontends (Cam Jackson, martinfowler.com). Định nghĩa \"An architectural style where independently deliverable frontend\"; ghép lúc build: \"lockstep release process that we would recommend strongly against\"; iframe: \"they make routing, history, and\" / \"deep-linking more complicated\"; ghép bằng JavaScript \"probably the most flexible\" và \"the one that we see teams adopting most frequently\"; \"vertical slices of business functionality, rather than around technical\"; mỗi micro frontend \"should have its own\" / \"continuous delivery pipeline\"; giao tiếp \"communicate as little as possible\", custom events, callbacks, address bar; mỗi phần \"its own redux store\"; Payload size \"forcing our customers to download React\" / \"n times\", hợp đồng ngầm \"we all must use these exact versions\"; Environment differences \"global styles that may be brought along by the container\"; Operational and governance complexity; Styling \"CSS as a language is inherently global\"; Incremental upgrades \"each micro frontend can be upgraded whenever it makes sense\"."
- id: e2
  loai: nguon
  url: https://webpack.js.org/concepts/module-federation/
  ghi-chu: "webpack Module Federation: \"Multiple separate builds should form a single application. These separate builds act like containers and can expose and consume code among themselves\"; \"An already-loaded version is never replaced.\"; \"if the shared module has already been used (loaded), the newly provided one is ignored without a warning\"."
- id: e3
  loai: nguon
  url: https://webpack.js.org/plugins/module-federation-plugin/
  ghi-chu: "ModuleFederationPlugin: share scope \"can hold several versions of the same module at once\", consumer \"gets the highest one that satisfies its own requiredVersion\", \"at the cost of shipping both\"; \"singleton: true gives up that guarantee to keep one instance, and warns when the chosen version does not satisfy a consumer\"; singleton \"only allows a single version of the shared module in the shared scope\", \"Some libraries use a global internal state (e.g. react, react-dom). Thus, it is critical to have only one instance of the library running at a time.\""
- id: e4
  loai: nguon
  url: https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/script/type/importmap
  ghi-chu: "MDN import maps: \"An import map is a JSON object that allows developers to control how the browser resolves module specifiers when importing JavaScript modules.\"; nhãn Baseline Widely available, \"It’s been available across browsers since March 2023.\""
- id: e10
  loai: chua-kiem
  ghi-chu: Số liệu giả định để dựng tình huống, không phải số đo thật.
- id: e11
  loai: chua-kiem
  ghi-chu: Nhận định thiết kế và kinh nghiệm (build chậm thì chia module và cache build rẻ hơn, CSS module và @layer, chuỗi tải remoteEntry làm LCP xấu, đo thành công bằng số lần deploy độc lập, khi nào không nên tách, context React không qua hai bản, Error Boundary cho remote, version skew, focus và tiêu đề do shell quản lý). Chưa đối chiếu với nguồn chính thức.
:::
