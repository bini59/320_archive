import type { Locale } from "@/i18n/config";

export const LEGAL_DOC_KEYS = ["terms", "privacy", "refund"] as const;
export type LegalDocKey = (typeof LEGAL_DOC_KEYS)[number];

export interface LegalSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  title: string;
  updatedAt: string;
  intro: string;
  sections: LegalSection[];
}

export const LEGAL_DOCUMENTS: Record<LegalDocKey, Record<Locale, LegalDocument>> = {
  terms: {
    en: {
      title: "Terms of Service",
      updatedAt: "2026-12-01",
      intro:
        "These Terms of Service govern your access to and use of InAmber, a personal web archiving service operated by bini59. By creating an account or using InAmber, you agree to these terms.",
      sections: [
        {
          heading: "1. Service Description",
          paragraphs: [
            "InAmber allows you to save snapshots of publicly accessible web pages—including rendered views, sanitized reading views, and original HTML—into your personal library, organize them into folders, and optionally publish shareable links.",
          ],
        },
        {
          heading: "2. Account & Acceptable Use",
          paragraphs: [
            "You are responsible for maintaining the security of your account and for the URLs you choose to archive. You agree not to use InAmber to:",
          ],
          bullets: [
            "Bypass authentication walls, paywalls, or access controls you are not authorized to access.",
            "Archive, store, or distribute unlawful, infringing, or malicious content.",
            "Abuse or overload the capture infrastructure with automated scraping beyond normal personal use.",
          ],
        },
        {
          heading: "3. Content Ownership & Copyright",
          paragraphs: [
            "Third-party web pages you archive remain the intellectual property of their respective owners. InAmber provides archiving tools for personal reference, research, and preservation. You are solely responsible for ensuring that any archive you mark as public complies with applicable copyright and privacy laws.",
          ],
        },
        {
          heading: "4. Plans & Billing",
          paragraphs: [
            "InAmber offers a Free tier and a paid Pro tier processed via Polar. Paid subscriptions renew automatically according to the selected billing cycle (monthly or annual) unless canceled prior to renewal through the billing portal in Settings. Pricing and plan limits may be updated with prior notice.",
          ],
        },
        {
          heading: "5. Availability & Limitation of Liability",
          paragraphs: [
            "InAmber is provided on an \"as is\" and \"as available\" basis. While we strive for reliable long-term storage, some dynamic websites may not render identically to the live site. To the fullest extent permitted by law, InAmber is not liable for indirect or consequential damages arising from service interruptions or data loss.",
          ],
        },
        {
          heading: "6. Contact",
          paragraphs: [
            "If you have questions about these Terms of Service or need to report copyright or abuse concerns, please contact us at contact@bini59.dev.",
          ],
        },
      ],
    },
    ko: {
      title: "이용약관",
      updatedAt: "2026-12-01",
      intro:
        "본 이용약관은 bini59가 운영하는 개인용 웹 아카이브 서비스 InAmber의 이용 조건 및 절차를 규정합니다. 계정을 생성하거나 서비스를 이용함으로써 본 약관에 동의하게 됩니다.",
      sections: [
        {
          heading: "1. 서비스 내용",
          paragraphs: [
            "InAmber는 공개적으로 접근 가능한 웹 페이지의 렌더링 스냅숏, 정제된 리더 뷰, 원본 HTML을 개인 보관함에 저장하고 폴더로 정리하며, 사용자가 원할 경우 공개 링크로 공유할 수 있는 기능을 제공합니다.",
          ],
        },
        {
          heading: "2. 계정 및 허용되는 이용",
          paragraphs: [
            "사용자는 자신의 계정 보안과 저장하는 URL에 대한 책임을 집니다. 다음 행위는 금지됩니다.",
          ],
          bullets: [
            "권한이 없는 인증 영역이나 접근 제한을 우회하여 콘텐츠를 수집하는 행위",
            "불법적이거나 타인의 권리를 침해하거나 악성 코드를 포함한 콘텐츠를 저장·유포하는 행위",
            "정상적인 개인 아카이빙 범위를 벗어난 대량 자동 크롤링으로 서비스 인프라에 과부하를 주는 행위",
          ],
        },
        {
          heading: "3. 콘텐츠 권리 및 저작권",
          paragraphs: [
            "저장된 제3자 웹 페이지의 지식재산권은 원저작자에게 귀속됩니다. InAmber는 개인 참고, 리서치 및 보존 목적의 도구를 제공하며, 아카이브를 공개 상태로 전환할 경우 관련 저작권법 및 개인정보 법령 준수 책임은 사용자에게 있습니다.",
          ],
        },
        {
          heading: "4. 요금제 및 결제",
          paragraphs: [
            "InAmber는 무료(Free) 플랜과 Polar 결제로 제공되는 유료(Pro) 플랜을 제공합니다. 유료 구독은 선택한 주기(월간 또는 연간)에 따라 자동 갱신되며, 설정의 구독 관리 포털에서 갱신 전 언제든 해지할 수 있습니다. 요금 및 제공 한도는 사전 공지 후 변경될 수 있습니다.",
          ],
        },
        {
          heading: "5. 서비스 제공 및 면책",
          paragraphs: [
            "서비스는 \"있는 그대로(as is)\" 제공됩니다. 안정적인 장기 보존을 위해 노력하지만, 일부 동적 웹사이트는 원본과 완벽히 동일하게 렌더링되지 않을 수 있습니다. 법령이 허용하는 최대 범위 내에서 서비스 중단이나 데이터 손실로 인한 간접 손해에 대해 책임을 지지 않습니다.",
          ],
        },
        {
          heading: "6. 문의",
          paragraphs: [
            "이용약관 관련 문의나 저작권·권리 침해 신고는 contact@bini59.dev로 연락해 주시기 바랍니다.",
          ],
        },
      ],
    },
    ja: {
      title: "利用規約",
      updatedAt: "2026-12-01",
      intro:
        "本利用規約は、bini59 が運営する個人向けウェブアーカイブサービス InAmber の利用条件を定めるものです。アカウントを作成または本サービスを利用することにより、本規約に同意したものとみなされます。",
      sections: [
        {
          heading: "1. サービス内容",
          paragraphs: [
            "InAmber は、公開されているウェブページのレンダリングスナップショット、リーダー表示、原文 HTML を個人のライブラリに保存し、フォルダ整理や任意の公開リンク共有を行うためのサービスです。",
          ],
        },
        {
          heading: "2. アカウントと禁止事項",
          paragraphs: [
            "ユーザーは自身のアカウント管理および保存する URL について責任を負います。以下の行為を禁止します。",
          ],
          bullets: [
            "権限のない認証壁やアクセス制限を回避してコンテンツを取得する行為",
            "違法、権利侵害、または悪意のあるコンテンツを保存・配布する行為",
            "通常の個人利用を超える自動スクレイピング等によりインフラへ過度な負荷をかける行為",
          ],
        },
        {
          heading: "3. 著作権および権利帰属",
          paragraphs: [
            "保存された第三者のウェブページの知的財産権は各権利者に帰属します。InAmber は個人的な参照・調査・保存のためのツールを提供するものであり、アーカイブを公開設定にする場合は適用される著作権法および関連法令を遵守する責任がユーザーにあります。",
          ],
        },
        {
          heading: "4. 料金プランと請求",
          paragraphs: [
            "InAmber は無料（Free）プランと、Polar 決済で提供される有料（Pro）プランを提供します。有料サブスクリプションは選択した周期（月払いまたは年払い）で自動更新され、設定のカスタマーポータルから更新前であればいつでも解約できます。料金や上限を変更する場合は事前に通知します。",
          ],
        },
        {
          heading: "5. 免責事項",
          paragraphs: [
            "本サービスは現状有姿で提供されます。一部の動的なウェブサイトは元サイトと完全に同一に表示されない場合があります。適用法令が認める最大限の範囲で、サービス中断やデータ損失による間接損害について責任を負いません。",
          ],
        },
        {
          heading: "6. お問い合わせ",
          paragraphs: [
            "本規約に関するご質問や権利侵害のご連絡は、contact@bini59.dev までお問い合わせください。",
          ],
        },
      ],
    },
    zh: {
      title: "服务条款",
      updatedAt: "2026-12-01",
      intro:
        "本服务条款适用于你对由 bini59 运营的个人网页归档服务 InAmber 的访问与使用。创建账户或使用 InAmber 即表示你同意本条款。",
      sections: [
        {
          heading: "1. 服务说明",
          paragraphs: [
            "InAmber 允许你将公开可访问网页的渲染快照、纯净阅读视图与原始 HTML 保存至个人归档库，通过文件夹进行整理，并按需生成公开分享链接。",
          ],
        },
        {
          heading: "2. 账户与合规使用",
          paragraphs: [
            "你有责任妥善保管账户安全，并对你选择归档的 URL 负责。你同意不利用 InAmber 从事以下行为：",
          ],
          bullets: [
            "绕过你无权访问的身份验证、付费墙或访问控制机制。",
            "归档、存储或传播违法、侵权或恶意内容。",
            "超出正常个人使用范围进行大规模自动化抓取，导致基础设施过载。",
          ],
        },
        {
          heading: "3. 内容归属与版权",
          paragraphs: [
            "你所归档的第三方网页知识产权仍归原作者或权利人所有。InAmber 仅提供用于个人参考、研究和留存的归档工具；若你将某条归档设为公开，需自行确保符合适用的版权与隐私法规。",
          ],
        },
        {
          heading: "4. 订阅方案与计费",
          paragraphs: [
            "InAmber 提供免费（Free）方案与通过 Polar 处理支付的付费（Pro）方案。付费订阅将按所选周期（按月或按年）自动续费，你可随时在设置的订阅管理门户中于续费前取消。价格与配额调整将提前通知。",
          ],
        },
        {
          heading: "5. 服务可用性与责任限制",
          paragraphs: [
            "InAmber 按“现状”和“可用”基础提供服务。部分高度动态的网页快照可能与原站点存在细微差异。在法律允许的最大范围内，我们不对因服务中断或数据损失引起的间接损失承担责任。",
          ],
        },
        {
          heading: "6. 联系方式",
          paragraphs: [
            "如对本服务条款有任何疑问，或需提交版权与滥用举报，请联系 contact@bini59.dev。",
          ],
        },
      ],
    },
  },
  privacy: {
    en: {
      title: "Privacy Policy",
      updatedAt: "2026-12-01",
      intro:
        "This Privacy Policy explains what information InAmber collects when you use our web archiving service, how we use and store it, and the choices you have over your data.",
      sections: [
        {
          heading: "1. Information We Collect",
          paragraphs: [
            "We collect only the minimum information needed to run InAmber reliably:",
          ],
          bullets: [
            "Account details provided via bini59 SSO (such as your email address, display name, and user identifier).",
            "Content you explicitly save: submitted URLs, captured HTML, rendered assets, folders, tags, and visibility settings.",
            "Basic preference cookies such as your selected interface language (NEXT_LOCALE) and theme preference.",
          ],
        },
        {
          heading: "2. How We Use Your Data",
          paragraphs: [
            "Your data is used strictly to authenticate your session, capture and render the pages you request, organize your personal library, and serve archives you explicitly mark as public. We do not sell your personal information or archived library to third parties.",
          ],
        },
        {
          heading: "3. Privacy by Default",
          paragraphs: [
            "All newly saved archives are private to your account by default. Only archives that you explicitly switch to public visibility can be viewed via public archive listings or share links.",
          ],
        },
        {
          heading: "4. Data Storage & Retention",
          paragraphs: [
            "Archived snapshots and metadata are stored on our managed infrastructure until you delete them or request account deletion. When you delete an archive, its stored snapshot files and metadata are removed from active storage.",
          ],
        },
        {
          heading: "5. Your Rights & Contact",
          paragraphs: [
            "You may export, delete individual archives, or request deletion of your account data at any time by contacting contact@bini59.dev.",
          ],
        },
      ],
    },
    ko: {
      title: "개인정보처리방침",
      updatedAt: "2026-12-01",
      intro:
        "본 개인정보처리방침은 InAmber 서비스 이용 과정에서 수집되는 정보, 이용 목적, 보관 방식 및 이용자의 권리를 안내합니다.",
      sections: [
        {
          heading: "1. 수집하는 정보",
          paragraphs: [
            "InAmber는 서비스 운영에 필요한 최소한의 정보만 수집합니다.",
          ],
          bullets: [
            "bini59 SSO를 통해 제공되는 계정 정보(이메일 주소, 표시 이름, 사용자 식별자)",
            "사용자가 직접 저장한 콘텐츠: 요청 URL, 캡처된 HTML 및 렌더링 자산, 폴더, 태그, 공개 여부 설정",
            "인터페이스 언어(NEXT_LOCALE) 및 테마 설정 등 기본 환경 쿠키",
          ],
        },
        {
          heading: "2. 개인정보의 이용 목적",
          paragraphs: [
            "수집된 정보는 로그인 세션 인증, 요청한 웹 페이지의 스냅숏 캡처 및 렌더링, 개인 라이브러리 구성, 사용자가 공개로 지정한 아카이브 제공을 위해서만 사용됩니다. 이용자의 개인정보나 아카이브 데이터를 제3자에게 판매하지 않습니다.",
          ],
        },
        {
          heading: "3. 기본 비공개 원칙",
          paragraphs: [
            "새로 저장되는 모든 아카이브는 기본적으로 본인만 접근할 수 있는 비공개 상태로 유지됩니다. 사용자가 명시적으로 공개 설정한 항목만 공개 아카이브 목록 또는 공유 링크를 통해 열람할 수 있습니다.",
          ],
        },
        {
          heading: "4. 보관 및 파기",
          paragraphs: [
            "아카이브 스냅숏과 메타데이터는 사용자가 직접 삭제하거나 계정 삭제를 요청할 때까지 보관됩니다. 아카이브를 삭제하면 저장된 스냅숏 파일과 메타데이터가 활성 스토리지에서 제거됩니다.",
          ],
        },
        {
          heading: "5. 이용자 권리 및 문의",
          paragraphs: [
            "사용자는 언제든지 개별 아카이브를 삭제하거나 계정 및 데이터 삭제를 요청할 수 있습니다. 관련 문의는 contact@bini59.dev로 연락해 주세요.",
          ],
        },
      ],
    },
    ja: {
      title: "プライバシーポリシー",
      updatedAt: "2026-12-01",
      intro:
        "本プライバシーポリシーは、InAmber のご利用にあたって当社が収集する情報、その利用目的、保管方法、およびユーザーの権利について説明します。",
      sections: [
        {
          heading: "1. 収集する情報",
          paragraphs: [
            "InAmber はサービス提供に必要な最小限の情報のみを収集します。",
          ],
          bullets: [
            "bini59 SSO を通じて提供されるアカウント情報（メールアドレス、表示名、ユーザー識別子）",
            "ユーザーが保存したコンテンツ：対象 URL、取得した HTML およびアセット、フォルダ、タグ、公開設定",
            "表示言語（NEXT_LOCALE）やテーマ設定などの基本設定 Cookie",
          ],
        },
        {
          heading: "2. 情報の利用目的",
          paragraphs: [
            "収集した情報は、セッション認証、リクエストされたページの取得・レンダリング、個人ライブラリの管理、およびユーザーが公開設定にしたアーカイブの配信にのみ使用します。個人情報を第三者へ販売することはありません。",
          ],
        },
        {
          heading: "3. デフォルト非公開",
          paragraphs: [
            "新しく保存されたアーカイブはすべてデフォルトで非公開です。ユーザーが明示的に公開へ切り替えた項目のみ、公開アーカイブ一覧や共有リンクから閲覧可能になります。",
          ],
        },
        {
          heading: "4. データの保管と削除",
          paragraphs: [
            "保存されたスナップショットおよびメタデータは、ユーザーが削除するかアカウント削除を依頼するまで保管されます。アーカイブを削除すると、関連ファイルとメタデータはストレージから削除されます。",
          ],
        },
        {
          heading: "5. お問い合わせ",
          paragraphs: [
            "データの削除依頼やプライバシーに関するご質問は、contact@bini59.dev までご連絡ください。",
          ],
        },
      ],
    },
    zh: {
      title: "隐私政策",
      updatedAt: "2026-12-01",
      intro:
        "本隐私政策说明当你使用 InAmber 网页归档服务时，我们收集哪些信息、如何使用和保存这些信息，以及你对自身数据所享有的权利。",
      sections: [
        {
          heading: "1. 我们收集的信息",
          paragraphs: [
            "我们仅收集维持 InAmber 稳定运行所需的最少信息：",
          ],
          bullets: [
            "通过 bini59 SSO 提供的账户信息（如电子邮箱、显示名称及用户标识）。",
            "你主动提交并保存的内容：目标 URL、抓取的 HTML 与静态资源、文件夹、标签及可见性设置。",
            "基础偏好 Cookie，例如界面语言（NEXT_LOCALE）与主题偏好设置。",
          ],
        },
        {
          heading: "2. 信息的使用方式",
          paragraphs: [
            "你的数据仅用于登录会话认证、抓取并渲染你请求的网页、管理你的个人归档库，以及展示你主动设为公开的归档内容。我们不会向任何第三方出售你的个人信息或归档数据。",
          ],
        },
        {
          heading: "3. 默认私密保护",
          paragraphs: [
            "所有新建归档默认仅对你本人可见。只有当你明确将某条归档切换为公开状态时，它才会出现在公开归档列表或通过分享链接被访问。",
          ],
        },
        {
          heading: "4. 数据存储与删除",
          paragraphs: [
            "归档快照与元数据将保存至你主动删除或申请注销账户为止。删除单条归档后，其对应的快照文件与元数据将从活跃存储中移除。",
          ],
        },
        {
          heading: "5. 你的权利与联系方式",
          paragraphs: [
            "你可以随时删除个人归档，或通过 contact@bini59.dev 联系我们申请删除账户及相关数据。",
          ],
        },
      ],
    },
  },
  refund: {
    en: {
      title: "Refund Policy",
      updatedAt: "2026-12-01",
      intro:
        "This Refund Policy outlines how cancellations and refunds work for paid InAmber Pro subscriptions processed via Polar.",
      sections: [
        {
          heading: "1. Free Plan",
          paragraphs: [
            "The InAmber Free plan is completely free of charge and does not require a credit card.",
          ],
        },
        {
          heading: "2. 14-Day Refund Window",
          paragraphs: [
            "For initial InAmber Pro subscriptions (monthly or annual), you may request a full refund within 14 days of your first charge if the service does not meet your needs.",
          ],
        },
        {
          heading: "3. Subscription Cancellations",
          paragraphs: [
            "You can cancel your Pro subscription at any time. Upon cancellation, your Pro benefits continue until the end of the current billing period, after which your account returns to the Free plan without losing existing archived pages.",
          ],
        },
        {
          heading: "4. Billing Errors & Duplicate Charges",
          paragraphs: [
            "If you were charged in error or experienced a duplicate transaction, please reach out immediately and we will investigate and issue a prompt refund.",
          ],
        },
        {
          heading: "5. How to Request a Refund",
          paragraphs: [
            "To request a refund or ask a billing question, email contact@bini59.dev with your account email and order receipt details. Refunds are processed back to the original payment method.",
          ],
        },
      ],
    },
    ko: {
      title: "환불 정책",
      updatedAt: "2026-12-01",
      intro:
        "본 환불 정책은 Polar를 통해 결제되는 InAmber Pro 유료 구독의 결제 취소 및 환불 기준을 안내합니다.",
      sections: [
        {
          heading: "1. 무료 플랜",
          paragraphs: [
            "InAmber Free 플랜은 무료로 제공되며 별도의 결제 수단 등록을 요구하지 않습니다.",
          ],
        },
        {
          heading: "2. 14일 환불 보장",
          paragraphs: [
            "InAmber Pro 최초 구독(월간 또는 연간)의 경우, 서비스가 기대에 맞지 않으면 첫 결제일로부터 14일 이내에 전액 환불을 요청할 수 있습니다.",
          ],
        },
        {
          heading: "3. 구독 해지",
          paragraphs: [
            "Pro 구독은 언제든지 해지할 수 있습니다. 해지 시 현재 결제 기간이 끝날 때까지 Pro 기능이 유지되며, 기간 종료 후에는 기존 아카이브 데이터를 유지한 채 Free 플랜으로 전환됩니다.",
          ],
        },
        {
          heading: "4. 오결제 및 중복 결제",
          paragraphs: [
            "시스템 오류로 인한 오결제나 중복 결제가 발생한 경우 즉시 알려 주시면 확인 후 신속히 환불 처리해 드립니다.",
          ],
        },
        {
          heading: "5. 환불 요청 방법",
          paragraphs: [
            "환불 요청 또는 결제 문의는 계정 이메일과 결제 영수증 정보를 포함해 contact@bini59.dev로 보내 주세요. 환불은 원래 결제 수단으로 처리됩니다.",
          ],
        },
      ],
    },
    ja: {
      title: "返金ポリシー",
      updatedAt: "2026-12-01",
      intro:
        "本返金ポリシーは、Polar 決済で提供される InAmber Pro 有料サブスクリプションの解約および返金の条件を定めるものです。",
      sections: [
        {
          heading: "1. 無料プラン",
          paragraphs: [
            "InAmber Free プランは完全無料でご利用いただけ、クレジットカードの登録は不要です。",
          ],
        },
        {
          heading: "2. 14日間の返金保証",
          paragraphs: [
            "InAmber Pro の初回購読（月払い・年払い）については、初回決済日から 14 日以内であれば理由を問わず全額返金をリクエストできます。",
          ],
        },
        {
          heading: "3. サブスクリプションの解約",
          paragraphs: [
            "Pro サブスクリプションはいつでも解約できます。解約後も現在の請求期間の終了までは Pro 機能をご利用いただけ、期間終了後は既存のアーカイブを保持したまま Free プランへ移行します。",
          ],
        },
        {
          heading: "4. 誤請求・重複決済",
          paragraphs: [
            "誤請求や重複決済が発生した場合は速やかにご連絡ください。確認のうえ迅速に返金いたします。",
          ],
        },
        {
          heading: "5. 返金のリクエスト方法",
          paragraphs: [
            "返金のご依頼や請求に関するお問い合わせは、アカウントのメールアドレスと領収書情報を添えて contact@bini59.dev までご連絡ください。返金は元の決済手段へ処理されます。",
          ],
        },
      ],
    },
    zh: {
      title: "退款政策",
      updatedAt: "2026-12-01",
      intro:
        "本退款政策说明通过 Polar 支付的 InAmber Pro 付费订阅的取消与退款规则。",
      sections: [
        {
          heading: "1. 免费方案",
          paragraphs: [
            "InAmber Free 方案完全免费使用，无需绑定信用卡或任何支付方式。",
          ],
        },
        {
          heading: "2. 14 天退款保障",
          paragraphs: [
            "对于首次订阅 InAmber Pro（按月或按年）的用户，如服务未能满足你的需求，可在首次扣款后的 14 天内申请全额退款。",
          ],
        },
        {
          heading: "3. 取消订阅",
          paragraphs: [
            "你可以随时取消 Pro 订阅。取消后，你的 Pro 权益将保留至当前计费周期结束，随后账户将自动切回 Free 方案，已有归档内容不会丢失。",
          ],
        },
        {
          heading: "4. 误扣与重复扣款",
          paragraphs: [
            "如遇到系统异常导致的误扣或重复扣款，请立即联系我们，核实后我们将尽快为你办理退款。",
          ],
        },
        {
          heading: "5. 如何申请退款",
          paragraphs: [
            "如需申请退款或咨询账单问题，请将你的账户邮箱与订单收据信息发送至 contact@bini59.dev。退款将原路退回至原支付方式。",
          ],
        },
      ],
    },
  },
};
