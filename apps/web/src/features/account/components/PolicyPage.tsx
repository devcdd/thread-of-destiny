import type { MouseEvent, ReactNode } from "react";
import { INSTAGRAM_URL, SUPPORT_EMAIL } from "@/shared/lib/links";
import { navigate, type TPolicyPage } from "@/app/router";
import { BackTitle, goBackOr, PageHeader } from "@/shared/ui/PageHeader";
import { cx } from "@/shared/ui/ui";

const goBack = goBackOr("/");

const TITLES: Record<TPolicyPage, string> = {
  privacy: "개인정보 처리방침",
  terms: "이용약관",
  support: "고객 지원",
  "account-deletion": "계정과 기록 지우기",
};

const PAGES: Record<TPolicyPage, () => ReactNode> = {
  privacy: () => <Privacy />,
  terms: () => <Terms />,
  support: () => <Support />,
  "account-deletion": () => <AccountDeletion />,
};

/** 개인정보 처리방침, 이용약관, 고객 지원, 계정 지우는 방법. 앱 심사에 이 주소를 내서 로그인하지 않아도 열린다 */
export const PolicyPage = ({ page }: { page: TPolicyPage }) => (
  <main className="mx-auto min-h-dvh max-w-3xl px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-32 sm:px-6">
    <PageHeader>
      <BackTitle title={TITLES[page]} onBack={goBack} />
    </PageHeader>
    <article className="mt-2 rounded-3xl border border-line bg-card p-5 text-[0.95rem] leading-relaxed break-keep">
      {PAGES[page]()}
    </article>
  </main>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-6 first:mt-0">
    <h2 className="mb-2 font-bold">{title}</h2>
    <div className="flex flex-col gap-2">{children}</div>
  </section>
);

const List = ({ items }: { items: ReactNode[] }) => (
  <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-muted">
    {items.map((item, index) => (
      <li key={index}>{item}</li>
    ))}
  </ul>
);

/** 좁은 화면에서는 옆으로 밀지 않고 읽게 한 줄을 위아래로 쌓고, 둘째 칸부터 칸 이름을 앞에 붙인다 */
const Table = ({ head, rows }: { head: string[]; rows: ReactNode[][] }) => (
  <table className="w-full border-collapse text-[0.85rem] max-md:block">
    <thead className="max-md:hidden">
      <tr>
        {head.map(cell => (
          <th key={cell} className="border-b border-line px-2 py-1.5 text-left font-bold whitespace-nowrap">
            {cell}
          </th>
        ))}
      </tr>
    </thead>
    <tbody className="max-md:block">
      {rows.map((row, rowIndex) => (
        <tr key={rowIndex} className="max-md:block max-md:border-b max-md:border-line max-md:py-2 max-md:first:border-t">
          {row.map((cell, cellIndex) => (
            <td
              key={cellIndex}
              className={cx("align-top max-md:block max-md:py-0.5 md:border-b md:border-line md:px-2 md:py-1.5", cellIndex === 0 && "max-md:font-bold md:min-w-24")}
            >
              {cellIndex > 0 && <span className="text-muted md:hidden">{head[cellIndex]}: </span>}
              {cell}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

const ExternalLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="text-thread underline underline-offset-2">
    {children}
  </a>
);

const InternalLink = ({ path, children }: { path: string; children: ReactNode }) => (
  <a
    href={path}
    onClick={(event: MouseEvent) => {
      event.preventDefault();
      navigate(path);
    }}
    className="text-thread underline underline-offset-2"
  >
    {children}
  </a>
);

const Email = ({ address = SUPPORT_EMAIL, children = address }: { address?: string; children?: ReactNode }) => (
  <a href={`mailto:${address}`} className="text-thread underline underline-offset-2">
    {children}
  </a>
);

const EffectiveDate = ({ children }: { children: ReactNode }) => <p className="text-[0.85rem] text-muted">시행일: {children}</p>;

const Privacy = () => (
  <>
    <p>
      「운명의 실」(이하 "앱")은 이용자의 개인정보를 중요하게 생각하며, 「개인정보 보호법」 등 관련 법령을 지킵니다. 이 방침은 앱이 수집하고
      이용하고 보관하는 정보를 설명합니다.
    </p>
    <div className="mt-2 mb-6">
      <EffectiveDate>2027년 1월 4일</EffectiveDate>
      <p className="text-[0.85rem] text-muted">그 전까지는 2026년 12월 8일에 시행한 방침을 따릅니다. 바뀐 내용은 13조에 적었습니다.</p>
    </div>
    <Section title="1. 처리하는 개인정보 항목">
      <p>앱은 이용에 꼭 필요한 정보만 받습니다.</p>
      <Table
        head={["구분", "항목", "받는 때"]}
        rows={[
          ["로그인", 'Apple 계정 식별자, 이메일 주소(Apple의 "나의 이메일 가리기"를 쓰면 중계 이메일)', "Apple로 로그인할 때"],
          ["로그인", "카카오 회원번호, 카카오계정 이메일(이용자가 동의한 경우)", "카카오로 로그인할 때"],
          ["프로필", "닉네임, 프로필 사진, 표시 색, 생일", "이용자가 직접 입력할 때"],
          ["커플 정보", "사귄 날, 연결된 상대와 연결한 날, 초대 링크를 만들고 쓴 때, 연결 끊기를 신청한 사람과 때", "상대와 연결하거나 연결 끊기를 신청할 때"],
          [
            "기록",
            "끄적끄적 글과 사진, 오늘의 질문에 남긴 답, 임시저장한 글과 남기기 전에 올려 둔 사진, 댓글(음성 댓글의 녹음 포함), 하트",
            "이용자가 작성할 때",
          ],
          ["질문", "질문, 선택지, 답, 함께 고른 결론, 질문 안의 대화, 쓰고 고치고 읽은 때, 이따 답하겠다고 알린 때", "이용자가 작성할 때"],
          ["콕 찌르기", "보낸 때와 횟수, 살금살금 모드로 보냈는지", "이용자가 보낼 때"],
          ["채팅", "메시지, 사진, 음성 메시지의 녹음, 공지사항과 바꾼 기록, 함께 보낸 효과, 쓰고 고치고 읽은 때", "이용자가 보낼 때"],
          ["밸런스게임", "고른 답과 고른 때, 같이 하자고 알린 때", "이용자가 고를 때"],
          ["버킷리스트", "같이 하고 싶은 것, 카테고리, 갈 곳, 이룬 날과 체크한 사람, 한 줄 메모, 사진", "이용자가 작성할 때"],
          ["먹도감", "음식 이름, 카테고리, 먹은 날과 적은 사람, 메모, 사진, 장소, 댓글(음성 댓글의 녹음 포함)과 별점, 하트", "이용자가 작성할 때"],
          ["놀도감", "제목, 종류, 본 날과 체크한 사람, 메모, 사진이나 포스터, 장소", "이용자가 작성할 때"],
          ["일정", "일정 제목, 날짜와 시간, 장소, 메모, 알림 시각, 등록한 사람", "이용자가 등록할 때"],
          ["사진으로 일정 등록", "올린 사진, 어떻게 넣을지 적은 글, 질문에 고른 답", "이용자가 사진 읽기를 누를 때"],
          ["지도", "깃발을 꽂은 장소와 메모, 찾아가기에서 고른 수단과 보낸 때, 보낼 때 두 사람이 등록해 둔 위치", "이용자가 깃발을 꽂거나 찾아가기를 보낼 때"],
          [
            "선물과 연인 키우기",
            "주고받은 선물과 한마디, 선물이나 꾸며 준 것을 보고 고맙다고 한 때, 실타래와 이용권의 내역, 캐릭터의 이름과 모습과 방, 캐릭터를 키우기 시작한 때와 돌보고 꾸민 때, 놀아 달라고 부른 날, 고른 상태와 그 답, 만나기에서 나눈 말과 말한 때",
            "이용자가 선물하거나 캐릭터를 돌보고 꾸미거나 만나기에서 말할 때",
          ],
          ["내 위치", "이용자가 주소 검색으로 고른 장소 이름과 좌표", "이용자가 내 위치를 등록할 때"],
          ["실시간 위치", "기기 위치 좌표와 바라보는 방향", "이용자가 지도에서 위치 공유를 켠 동안"],
          ["설정", "받지 않을 알림의 종류, 밤에 조용히 받기, 살금살금 모드", "이용자가 설정할 때"],
          ["자동 생성 정보", "마지막 로그인 일시, 앱을 쓴 날짜, 로그인 유지 정보, 푸시 알림용 기기 토큰(Android 앱은 Firebase 설치 ID), 상대와 운영자에게 받은 소식 최근 40개(알림과 같은 문구), 접속 기록(IP 주소, 접속한 때, 부른 주소, 기기와 브라우저 종류)", "앱을 이용할 때"],
        ]}
      />
      <List
        items={[
          "내 위치 좌표는 소수점 넷째 자리(약 11m 단위)로 줄여 저장합니다. 연결된 상대에게는 장소 이름과 지도 위의 위치, 두 사람 사이의 거리를 보여 줍니다.",
          "기기 위치는 지도를 보거나 장소를 찾을 때만 씁니다. 이용자가 위치 공유를 켠 동안에만 서버에 저장해 연결된 상대의 지도에 보여 주고, 사람마다 마지막 위치 하나만 둡니다. 지나간 위치는 쌓아 두지 않습니다.",
          "장소를 찾을 때 이용자가 기기 위치를 허용했으면, 가까운 곳부터 보여 주려고 약 11m 단위로 줄인 기기 위치를 검색어와 함께 보냅니다. 이 위치는 저장하지 않습니다.",
          "사진으로 일정 등록에 올린 사진과 적은 글, 고른 답은 사진에서 일정을 읽는 데만 쓰고 서버에 저장하지 않습니다. 이용자가 등록한 일정만 남습니다.",
          "앱은 광고, 분석, 추적 도구를 쓰지 않습니다.",
        ]}
      />
    </Section>
    <Section title="2. 개인정보의 처리 목적">
      <List
        items={[
          "회원 식별과 로그인 유지",
          "두 사람의 계정 연결과 서비스 제공: 끄적끄적, 댓글, 채팅, 질문, 밸런스게임, 버킷리스트, 먹도감, 놀도감, 캘린더, 지도, 선물, 연인 키우기, 통계",
          "상대의 활동과 일정 알림 발송",
          "문의 응대와 공지 전달",
          "부정 이용 방지와 서비스 안정성 확보",
          "서비스 이용 통계(가입자 수와 일별 이용자 수) 집계",
        ]}
      />
    </Section>
    <Section title="3. 보유 기간과 파기">
      <List
        items={[
          "개인정보는 회원 탈퇴 때까지 보유합니다.",
          "탈퇴를 신청하면 30일 동안 보관한 뒤 지웁니다. 30일 안에 다시 로그인하면 탈퇴를 취소하고 그대로 이용할 수 있습니다.",
          "30일이 지나면 계정과 함께, 연결된 두 사람이 함께 쌓은 기록(글, 사진, 댓글과 녹음, 채팅, 질문, 밸런스게임, 버킷리스트, 먹도감, 놀도감, 일정, 깃발과 찾아가기, 선물, 연인 키우기)도 모두 지웁니다. 지운 정보는 되살릴 수 없습니다.",
          "연결 끊기를 신청하면 상대가 동의한 때, 동의하지 않으면 신청하고 30일이 지난 때에 두 사람이 함께 쌓은 기록을 모두 지웁니다. 두 사람의 계정과 프로필, 등록한 내 위치, 실타래는 남습니다.",
          "이용자가 직접 지운 글, 사진, 댓글과 녹음, 질문, 버킷리스트, 먹도감, 놀도감, 일정, 내 위치는 그 즉시 지웁니다. 채팅과 질문 안의 대화에서 지운 메시지는 내용과 사진, 녹음을 지우고 지웠다는 표시만 남깁니다. 채팅의 공지사항과 바꾼 기록은 두 사람의 기록을 지울 때 함께 지웁니다.",
          '지도에서 뽑은 깃발은 다시 꽂을 수 있게 남겨 두고, 지도 검색 화면의 "뽑아 둔 곳"에서 지우면 그 즉시 지웁니다.',
          "받은 소식은 최근 40개까지만 둡니다. 원래 기록을 지워도 이미 보낸 알림의 문구는 상대의 받은 소식에 남아 있을 수 있습니다.",
          "실시간 위치는 위치 공유를 끄면 바로 지우고, 지도를 나가거나 앱을 닫아 2분 넘게 새 위치가 오지 않으면 자동으로 지웁니다.",
          "푸시 알림용 기기 토큰은 로그아웃하거나 탈퇴를 신청할 때, 기기 설정에서 알림을 끄고 앱을 열 때 지웁니다.",
          "글을 남기기 전에 올려 둔 사진은 글에 붙이지 않은 채 7일이 지나면 지웁니다.",
          "앱을 쓴 날짜는 일별 이용자 수를 세는 데만 쓰고, 90일이 지나면 지웁니다.",
          "접속 기록은 15일 안에 지웁니다.",
          "전자 파일은 복구할 수 없는 방법으로 지웁니다.",
        ]}
      />
    </Section>
    <Section title="4. 개인정보의 제3자 제공">
      <p>앱은 이용자의 개인정보를 제3자에게 제공하지 않습니다. 다만 법령에 따라 수사기관이 적법한 절차로 요청한 경우는 예외로 합니다.</p>
      <p>앱은 연결된 상대에게 이용자가 남긴 기록을 보여 주는 서비스입니다. 이용자가 작성한 기록, 프로필, 일정, 등록한 내 위치, 위치 공유를 켠 동안의 실시간 위치는 연결된 상대에게 보입니다.</p>
    </Section>
    <Section title="5. 개인정보 처리의 위탁">
      <Table
        head={["수탁자", "위탁 업무"]}
        rows={[
          ["Amazon Web Services, Inc.", "서버 운영과 데이터 보관"],
          ["Apple Inc.", "iOS 앱의 푸시 알림 전송(Apple Push Notification service)"],
          ["Google LLC", "Android 앱의 푸시 알림 전송(Firebase Cloud Messaging)"],
          ["OpenAI OpCo, LLC", "사진으로 일정 등록에 올린 사진에서 일정 읽기"],
          [
            "주식회사 카카오",
            "카카오 로그인, 장소 검색(검색어와 찾는 자리의 좌표만 전송), 지도에서 누른 자리의 주소 찾기(좌표만 전송), 지도 표시(지도 화면에 보이는 지역의 지도만 요청)",
          ],
        ]}
      />
      <p>아래 정보는 누구의 것인지 적지 않고 보냅니다.</p>
      <List
        items={[
          "장소 검색과 주소 찾기: 검색어와 좌표만 주식회사 카카오에 보냅니다.",
          "놀도감의 영화와 시리즈 찾기: 검색어만 The Movie Database(TMDB)에 보냅니다.",
          "지도의 날씨: 두 사람이 있는 곳이 든 5km 격자의 번호만 기상청에 보냅니다.",
        ]}
      />
      <p>지도와 글꼴, 찾은 영화의 포스터는 이용자의 기기가 카카오, jsDelivr, TMDB의 서버에서 바로 받습니다. 이때 인터넷으로 파일을 받을 때처럼 기기의 IP 주소가 그 서버에 전해집니다.</p>
    </Section>
    <Section title="6. 개인정보의 국외 이전">
      <Table
        head={["받는 자", "이전하는 국가", "이전 항목", "이전 일시와 방법", "목적", "보유 기간"]}
        rows={[
          [
            <>
              Apple Inc.
              <br />
              <ExternalLink href="https://www.apple.com/kr/legal/privacy/contact/">문의처</ExternalLink>
            </>,
            "미국",
            "푸시 알림용 기기 토큰, 알림 문구(닉네임과 글 일부가 들어갈 수 있음)",
            "알림을 보낼 때마다 네트워크로 전송",
            "푸시 알림 전송",
            "전송을 마칠 때까지",
          ],
          [
            <>
              Google LLC
              <br />
              <Email address="googlekrsupport@google.com">문의처</Email>
            </>,
            "미국 등 Google 데이터센터가 있는 국가",
            "Firebase 설치 ID, 알림 문구(닉네임과 글 일부가 들어갈 수 있음)",
            "알림을 켠 Android 앱을 열 때와 알림을 보낼 때마다 네트워크로 전송",
            "푸시 알림 전송",
            "알림 문구는 전송을 마칠 때까지(기기가 연결되지 않으면 최대 4주), Firebase 설치 ID는 앱이 삭제를 요청한 뒤 180일까지",
          ],
          [
            <>
              OpenAI OpCo, LLC
              <br />
              <Email address="privacy@openai.com">문의처</Email>
            </>,
            "미국 등 OpenAI의 서버가 있는 국가",
            "사진으로 일정 등록에 올린 사진, 어떻게 넣을지 적은 글, 질문에 고른 답, 두 사람의 닉네임",
            "사진으로 일정 등록에서 사진 읽기를 누를 때마다 네트워크로 전송",
            "사진에서 일정 읽기",
            "OpenAI가 오남용을 확인하려고 최대 30일(법령에 따라 더 길어질 수 있음). 모델 학습에는 쓰지 않음",
          ],
        ]}
      />
      <p>서버와 데이터는 국내(Amazon Web Services 서울 리전)에 보관합니다.</p>
      <p>
        푸시 알림의 국외 이전을 원하지 않으면 기기 설정에서 알림을 끄고 앱을 한 번 열어 주세요. 그 기기의 토큰을 지우고 알림 문구를 더 보내지 않습니다. 알림을 꺼도
        앱의 다른 기능은 그대로 쓸 수 있습니다.
      </p>
      <p>
        OpenAI로 가는 국외 이전을 원하지 않으면 사진으로 일정 등록을 쓰지 않으면 됩니다. 사진 읽기를 누를 때만 보내고, 쓰지 않아도 앱의 다른 기능은 그대로 쓸 수
        있습니다.
      </p>
    </Section>
    <Section title="7. 이용자의 권리와 행사 방법">
      <List
        items={[
          "이용자는 언제든 자신의 개인정보를 열람하거나 정정, 삭제, 처리 정지를 요구할 수 있습니다.",
          "프로필과 기록은 앱 안에서 직접 수정하거나 지울 수 있습니다.",
          "앱의 설정 > 계정 > 회원 탈퇴에서 언제든 탈퇴할 수 있습니다.",
          "그 밖의 요청은 아래 개인정보 문의처로 이메일을 보내 주세요. 지체 없이 처리하고 결과를 알려 드립니다.",
        ]}
      />
    </Section>
    <Section title="8. 쿠키와 기기 저장소">
      <List
        items={[
          "앱은 로그인 상태를 유지하고 화면 설정(글꼴, 테마)과 걸러 보던 조건, 지도에서 최근에 찾은 말, 이미 본 안내와 상대 글을 기억하려고 쿠키와 기기 저장소를 씁니다.",
          "쓰던 글과 답도 보내기 전까지 기기 저장소에 둡니다. 두 기기에서 쓴 글이 서로 다르면 뒤로 밀린 글을 그 기기에 7일 동안 둡니다.",
          "사진으로 일정 등록에서 이용자가 저장한 글은 지울 때까지 그 기기의 저장소에만 둡니다.",
          "광고나 분석용 쿠키는 쓰지 않습니다.",
          "브라우저 설정에서 쿠키를 거부할 수 있지만, 거부하면 로그인을 유지할 수 없습니다.",
        ]}
      />
    </Section>
    <Section title="9. 개인정보의 안전성 확보 조치">
      <List
        items={[
          "모든 통신을 HTTPS로 암호화합니다.",
          "로그인 유지 정보와 비밀번호는 원문이 아닌 해시값으로 저장합니다.",
          "서버와 데이터베이스는 관리 권한이 있는 사람만 접근할 수 있게 제한합니다.",
          "캘린더 구독 주소는 아는 사람 누구나 일정을 볼 수 있습니다. 주소가 새어 나갔다면 앱에서 새로 만들거나 지워 주세요.",
        ]}
      />
    </Section>
    <Section title="10. 만 14세 미만 아동">
      <p>앱은 만 14세 미만 아동의 가입을 받지 않습니다. 만 14세 미만 아동의 정보가 수집된 것을 알게 되면 바로 지웁니다.</p>
    </Section>
    <Section title="11. 개인정보 문의처">
      <p>개인정보 열람, 정정, 삭제 요청과 관련 불만은 아래 이메일로 보내 주세요.</p>
      <List items={[<>이메일: <Email /></>]} />
    </Section>
    <Section title="12. 권익 침해 구제 방법">
      <p>개인정보 침해에 대한 상담이나 피해 구제가 필요하면 아래 기관에 문의할 수 있습니다.</p>
      <List
        items={[
          <>개인정보분쟁조정위원회: 1833-6972 (<ExternalLink href="https://www.kopico.go.kr">www.kopico.go.kr</ExternalLink>)</>,
          <>개인정보침해신고센터: 국번 없이 118 (<ExternalLink href="https://privacy.kisa.or.kr">privacy.kisa.or.kr</ExternalLink>)</>,
          <>대검찰청: 국번 없이 1301 (<ExternalLink href="https://www.spo.go.kr">www.spo.go.kr</ExternalLink>)</>,
          <>경찰청: 국번 없이 182 (<ExternalLink href="https://ecrm.police.go.kr">ecrm.police.go.kr</ExternalLink>)</>,
        ]}
      />
    </Section>
    <Section title="13. 처리방침의 변경">
      <p>이 처리방침을 바꾸면 시행 7일 전에 앱 공지로 알립니다. 이용자 권리에 중요한 변경은 30일 전에 알립니다.</p>
      <p>2027년 1월 4일에 시행하는 방침에서 바뀐 내용은 아래와 같습니다.</p>
      <List
        items={[
          "Android 앱의 푸시 알림을 보내려고 Google LLC에 업무를 위탁하고 정보를 국외로 이전하는 내용을 더했습니다(1조, 5조, 6조).",
          "푸시 알림용 기기 토큰을 지우는 때와 국외 이전을 거부하는 방법을 자세히 적었습니다(3조, 6조).",
          "사진으로 일정 등록에 올린 사진에서 일정을 읽으려고 OpenAI OpCo, LLC에 업무를 위탁하고 정보를 국외로 이전하는 내용을 더했습니다(1조, 5조, 6조).",
          "채팅, 놀도감, 지도, 선물과 연인 키우기, 콕 찌르기, 설정에서 처리하는 항목과 버킷리스트, 먹도감, 질문, 커플 정보에 늘어난 항목을 적었습니다(1조).",
          "장소를 찾을 때 기기 위치를 함께 보낸다는 것과 장소, 영화, 날씨를 찾을 때 보내는 정보를 적었습니다(1조, 5조).",
          "연결 끊기를 신청했을 때 기록을 지우는 때, 뽑은 깃발과 받은 소식을 두는 기간을 더했습니다(3조).",
          "서버에 남는 접속 기록과 두는 기간, 기기 저장소에 두는 것을 자세히 적었습니다(1조, 3조, 8조).",
        ]}
      />
    </Section>
  </>
);

const Terms = () => (
  <>
    <div className="mb-6">
      <EffectiveDate>2027년 1월 4일</EffectiveDate>
      <p className="text-[0.85rem] text-muted">
        그 전까지는 2026년 12월 8일에 시행한 약관을 따릅니다. 제5조의 초대 링크 유효 시간을 24시간으로 늘렸고, 제6조에 늘어난 기능을, 제9조에 연결 끊기를,
        제12조에 Google Play에서 앱을 받은 경우를 더했습니다. 나머지는 같습니다.
      </p>
    </div>
    <Section title="제1조 (목적)">
      <p>이 약관은 「운명의 실」(이하 "서비스")을 이용하는 데 필요한 서비스 운영자(이하 "운영자")와 이용자의 권리, 의무, 책임을 정합니다.</p>
    </Section>
    <Section title="제2조 (용어)">
      <List
        items={[
          '"이용자"는 이 약관에 동의하고 서비스에 가입한 사람입니다.',
          '"상대"는 초대 링크로 이용자와 연결된 다른 이용자 한 명입니다.',
          '"기록"은 이용자가 서비스에 남긴 글, 사진, 댓글, 질문, 답, 일정 같은 모든 내용입니다.',
        ]}
      />
    </Section>
    <Section title="제3조 (약관의 효력과 변경)">
      <List
        items={[
          "이 약관은 서비스 화면에 게시해서 효력이 생깁니다.",
          "운영자는 관련 법령을 어기지 않는 범위에서 약관을 바꿀 수 있습니다. 바꾸면 시행 7일 전에, 이용자에게 불리한 변경은 30일 전에 앱 공지로 알립니다.",
          "바뀐 약관에 동의하지 않으면 탈퇴할 수 있습니다. 시행일 이후에도 계속 이용하면 동의한 것으로 봅니다.",
        ]}
      />
    </Section>
    <Section title="제4조 (가입)">
      <List
        items={[
          "만 14세 이상인 사람만 가입할 수 있습니다.",
          "Apple 또는 카카오 계정으로 로그인해서 가입합니다.",
          "다른 사람의 계정이나 정보로 가입하면 안 됩니다.",
        ]}
      />
    </Section>
    <Section title="제5조 (상대와 연결)">
      <List
        items={[
          "이용자는 초대 링크를 만들어 상대 한 명과 연결합니다. 초대 링크는 만든 뒤 24시간 안에 한 번만 쓸 수 있습니다.",
          "연결된 두 사람은 서로의 기록, 프로필, 일정을 볼 수 있습니다.",
          "초대 링크는 연결하려는 사람에게만 보내 주세요. 링크가 다른 사람에게 넘어가서 생긴 연결은 이용자의 책임입니다.",
        ]}
      />
    </Section>
    <Section title="제6조 (서비스 내용)">
      <List
        items={[
          "끄적끄적, 댓글과 하트, 채팅, 질문과 답, 밸런스게임, 버킷리스트, 먹도감, 놀도감, 두 사람의 캘린더, 지도, 선물, 연인 키우기, 알림, 통계를 제공합니다.",
          "지난 날짜에 기록을 남기는 이용권은 매달 한 장씩 무료로 쌓입니다. 이용권은 돈으로 바꾸거나 다른 사람에게 넘길 수 없습니다.",
          "서비스는 무료로 제공합니다.",
        ]}
      />
    </Section>
    <Section title="제7조 (이용자의 의무)">
      <p>이용자는 다음 행위를 하면 안 됩니다.</p>
      <List
        items={[
          "다른 사람의 개인정보나 계정을 몰래 쓰는 행위",
          "법령을 어기는 내용, 음란물, 다른 사람의 권리를 침해하는 내용을 올리는 행위",
          "상대의 동의 없이 상대의 기록을 외부에 퍼뜨리는 행위",
          "서비스를 비정상적으로 이용하거나 운영을 방해하는 행위",
        ]}
      />
      <p>운영자는 이를 어긴 이용자의 이용을 제한하거나 계정을 지울 수 있습니다.</p>
    </Section>
    <Section title="제8조 (기록의 권리와 책임)">
      <List
        items={[
          "기록의 저작권은 작성한 이용자에게 있습니다.",
          "운영자는 서비스를 제공하는 데 필요한 범위에서만 기록을 저장하고 보여 줍니다. 그 밖의 목적으로 쓰지 않습니다.",
          "기록 내용에 대한 책임은 작성한 이용자에게 있습니다.",
          "부적절한 기록은 아래 문의처로 신고할 수 있습니다. 운영자는 신고를 받으면 확인하고 필요한 조치를 합니다.",
        ]}
      />
    </Section>
    <Section title="제9조 (탈퇴, 연결 끊기와 기록 삭제)">
      <List
        items={[
          "이용자는 앱의 설정에서 언제든 탈퇴를 신청할 수 있습니다.",
          "탈퇴를 신청하고 30일이 지나면 계정을 지웁니다. 그 전에 다시 로그인하면 탈퇴를 취소할 수 있습니다.",
          <>
            <strong>계정을 지울 때 연결된 두 사람이 함께 쌓은 기록도 모두 지웁니다.</strong> 상대의 기록도 함께 지워지며, 지운 기록은 되살릴 수
            없습니다.
          </>,
          "탈퇴를 신청하면 상대에게 삭제 예정일을 안내합니다.",
          "이용자는 탈퇴하지 않고 상대와의 연결만 끊겠다고 앱의 설정에서 신청할 수 있습니다. 상대가 동의하면 바로, 동의하지 않아도 신청하고 30일이 지나면 연결이 끊깁니다. 그 전에는 신청한 사람이 취소할 수 있습니다.",
          "연결이 끊길 때도 두 사람이 함께 쌓은 기록을 모두 지우며, 지운 기록은 되살릴 수 없습니다. 두 사람의 계정은 남아서 새 상대와 연결할 수 있습니다.",
        ]}
      />
    </Section>
    <Section title="제10조 (서비스의 변경과 중단)">
      <List
        items={["운영자는 서비스 내용을 바꾸거나 점검을 위해 잠시 멈출 수 있습니다.", "서비스를 종료할 때는 30일 전에 앱 공지로 알립니다."]}
      />
    </Section>
    <Section title="제11조 (책임의 한계)">
      <List
        items={[
          "운영자는 천재지변, 통신 장애처럼 운영자가 막을 수 없는 사유로 생긴 손해에 책임지지 않습니다.",
          "운영자는 이용자 사이에 생긴 분쟁에 개입할 의무가 없고, 그로 인한 손해에 책임지지 않습니다. 다만 운영자의 고의나 중대한 과실이 있으면 예외로 합니다.",
          "무료 서비스이므로 기록이 사라지는 일에 대비해 중요한 사진은 기기에 따로 저장하기를 권합니다.",
        ]}
      />
    </Section>
    <Section title="제12조 (App Store와 Google Play 이용)">
      <List
        items={[
          "이 약관은 이용자와 운영자 사이의 계약이며, 앱을 내려받은 App Store의 Apple Inc.와 Google Play의 Google LLC는 당사자가 아닙니다.",
          "서비스와 그 내용에 대한 책임, 유지보수와 고객 지원, 제품 관련 청구 처리는 Apple이나 Google이 아닌 운영자가 맡습니다.",
          "서비스가 제3자의 지식재산권을 침해한다는 주장에 대한 조사와 해결도 Apple이나 Google이 아닌 운영자가 맡습니다.",
          "이용자는 App Store에서 앱을 받았으면 App Store 이용약관(Usage Rules)을, Google Play에서 받았으면 Google Play 서비스 약관도 지켜야 합니다.",
          "App Store에서 앱을 받은 이용자에게는 Apple과 그 자회사가 이 약관의 제3자 수익자이며, 이용자가 약관에 동의하면 Apple은 이용자에게 이 약관을 집행할 권리를 갖습니다.",
        ]}
      />
    </Section>
    <Section title="제13조 (준거법과 관할)">
      <p>이 약관은 대한민국 법을 따릅니다. 서비스 이용으로 생긴 분쟁은 「민사소송법」에 따른 관할 법원에서 해결합니다.</p>
    </Section>
    <Section title="문의">
      <List items={[<>이메일: <Email /></>]} />
    </Section>
  </>
);

const FAQ: { question: string; answer: string }[] = [
  {
    question: "상대와 어떻게 이어지나요?",
    answer:
      "로그인하고 닉네임을 정하면 초대 링크를 만들 수 있어요. 카카오톡으로 보내거나 링크를 복사해서 상대에게 보내 주세요. 상대가 링크를 열고 로그인하면 바로 이어져요.",
  },
  {
    question: "초대 링크가 열리지 않아요.",
    answer: "초대 링크는 만든 뒤 하루 안에 한 번만 쓸 수 있어요. 시간이 지났거나 이미 쓴 링크라면 새로 만들어 보내 주세요.",
  },
  {
    question: "지난 날짜에도 기록을 남길 수 있나요?",
    answer: "어제와 그제는 언제든 채울 수 있어요. 그보다 지난 날은 한 달에 한 장씩 쌓이는 이용권으로 남길 수 있어요.",
  },
  {
    question: "알림이 오지 않아요.",
    answer: "기기의 설정 > 알림 > 운명의 실에서 알림이 켜져 있는지 확인해 주세요. 앱의 설정 > 알림에서도 알림 상태를 볼 수 있어요.",
  },
  {
    question: "캘린더 구독 주소가 다른 사람에게 알려졌어요.",
    answer: "구독 주소를 아는 사람은 누구나 두 사람의 일정을 볼 수 있어요. 캘린더 화면에서 주소를 새로 만들거나 지우면 예전 주소는 바로 쓸 수 없게 돼요.",
  },
  {
    question: "탈퇴하지 않고 상대와의 연결만 끊을 수 있나요?",
    answer:
      "설정 > 계정 > 연결 끊기에서 신청할 수 있어요. 상대가 동의하면 바로, 동의하지 않아도 30일 뒤에 연결이 끊기고 두 사람이 함께 쌓은 기록이 모두 지워져요. 그 전까지는 신청을 취소할 수 있어요. 두 사람의 계정은 남아서 새 상대를 초대할 수 있어요.",
  },
  {
    question: "탈퇴하면 기록은 어떻게 되나요?",
    answer:
      "설정 > 계정 > 회원 탈퇴에서 신청하면 30일 뒤에 계정과 두 사람이 함께 쌓은 기록이 모두 지워져요. 상대의 기록도 함께 지워지니 신중하게 결정해 주세요. 30일 안에 다시 로그인하면 탈퇴를 취소할 수 있어요.",
  },
  {
    question: "사진을 기기에 저장하고 싶어요.",
    answer: "사진을 눌러 크게 본 뒤 저장 버튼을 누르면 기기에 저장돼요. 아이폰에서는 처음 저장할 때 사진 보관함 접근을 허용해 주세요.",
  },
];

/** Google Play가 앱을 지운 사람도 계정 삭제를 요청할 수 있는 웹 주소를 요구한다. 지우는 범위와 기간은 개인정보 처리방침 3조와 맞춘다 */
const AccountDeletion = () => (
  <>
    <p className="mb-6">「운명의 실」 계정과 기록을 지우는 방법이에요. 앱을 지웠어도 웹에서 신청할 수 있어요.</p>
    <Section title="직접 신청하기">
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 marker:text-muted">
        <li>
          앱을 열거나 <InternalLink path="/">thread-of-destiny.cdd.co.kr</InternalLink>에서 가입한 계정으로 로그인해요.
        </li>
        <li>이것저것 탭에서 설정을 열고 계정을 눌러요. 아직 상대와 이어지지 않았으면 초대 화면 맨 아래를 봐요.</li>
        <li>회원 탈퇴를 누르고 탈퇴 신청하기를 눌러요.</li>
      </ol>
    </Section>
    <Section title="이메일로 요청하기">
      <p>
        로그인할 수 없으면 <Email />로 가입한 방법(Apple, 카카오)과 닉네임을 적어 보내 주세요. 본인인지 확인한 뒤 처리하고 결과를 알려 드려요.
      </p>
    </Section>
    <Section title="지워지는 기록과 시기">
      <List
        items={[
          "신청하면 모든 기기에서 로그아웃되고, 30일 뒤에 계정이 지워져요. 그 전에 다시 로그인하면 취소할 수 있어요.",
          "계정과 함께 프로필, 로그인 정보, 기기 토큰, 두 사람이 함께 쌓은 기록(글, 사진, 댓글과 녹음, 채팅, 질문, 밸런스게임, 버킷리스트, 먹도감, 놀도감, 일정, 깃발과 찾아가기, 선물, 연인 키우기)이 모두 지워져요. 상대의 기록도 함께 지워져요.",
          "상대의 계정은 남지만 연결은 끊겨요. 지운 기록은 되살릴 수 없어요.",
        ]}
      />
    </Section>
    <Section title="계정은 두고 기록만 지우기">
      <p>글, 사진, 댓글, 일정 같은 기록은 그 기록을 연 화면에서 바로 지울 수 있어요.</p>
      <p>
        두 사람이 함께 쌓은 기록을 모두 지우려면 설정 &gt; 연결 끊기에서 신청해요. 상대가 동의하면 바로, 동의하지 않아도 30일 뒤에 연결이 끊기고 기록이 모두
        지워져요.
      </p>
    </Section>
  </>
);

const Support = () => (
  <>
    <p className="mb-6">「운명의 실」을 쓰다가 궁금한 점이나 불편한 점이 있으면 언제든 연락해 주세요.</p>
    <Section title="문의하기">
      <List
        items={[
          <>인스타그램 DM: <ExternalLink href={INSTAGRAM_URL}>@threadofdestiny.official</ExternalLink></>,
          <>이메일: <Email /></>,
          "앱 화면 아래의 인스타그램 아이콘을 눌러도 바로 문의할 수 있어요.",
          "보내 주실 때 기기 종류, 앱 버전(설정 화면 맨 아래, 누르면 복사돼요), 겪은 상황을 함께 적어 주시면 더 빨리 도와드릴 수 있어요.",
          "보통 영업일 기준 3일 안에 답장해요.",
        ]}
      />
    </Section>
    <Section title="신고하기">
      <p>부적절한 내용이나 원치 않는 연결 때문에 곤란하다면 인스타그램 DM이나 이메일로 알려 주세요. 이메일은 제목에 [신고]를 붙여 주시면 먼저 확인해요.</p>
    </Section>
    <Section title="자주 묻는 질문">
      <div className="flex flex-col">
        {FAQ.map(({ question, answer }) => (
          <details key={question} className="group border-b border-line py-3 last:border-b-0">
            <summary className="cursor-pointer list-none font-bold marker:hidden [&::-webkit-details-marker]:hidden">
              <span className="mr-1.5 inline-block text-muted transition-transform group-open:rotate-90">›</span>
              {question}
            </summary>
            <p className="mt-2 pl-4">{answer}</p>
          </details>
        ))}
      </div>
    </Section>
    <Section title="관련 문서">
      <List
        items={[
          <InternalLink path="/privacy">개인정보 처리방침</InternalLink>,
          <InternalLink path="/terms">이용약관</InternalLink>,
          <InternalLink path="/account-deletion">계정과 기록 지우기</InternalLink>,
        ]}
      />
    </Section>
  </>
);
