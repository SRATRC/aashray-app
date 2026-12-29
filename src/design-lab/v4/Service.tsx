// v4 centre services, S14: Maintenance, Support, Contact. Routes (src/app/design-lab/v4):
// maintenance, maintenance-sheet, support, contact. Opened from Home's "At the centre" cells.
//
// The backend decides, the lab only shows (aashray-backend controllers/client/
// maintenanceRequest.controller.js and support.controller.js, docs 09 §2 and §3):
//  - Maintenance: a Permanent Resident or Seva Kutir resident may ask at any time; anyone else
//    needs a CHECKED-IN room (else 400 "You are not checked in"). The member picks a department
//    (Electrical, Housekeeping, Maintenance), the place of the work and the detail. The status
//    words are open -> in progress -> closed. Staff comments are not shown to the member.
//  - Support: POST /support takes a topic (booking, payment, wifi, other) and an issue text; the
//    app asks for at least 10 characters. The backend only stores it: no staff list, no status,
//    no reply, no email. So the page shows no status and promises no answer.
//  - Contact: the real page is a list of department numbers (a tap calls, a long press copies),
//    9:30 AM - 5:30 PM. The numbers here are fakes.
//  Lab switches: maintenance ?checkedin=0 ?reqs=0
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Keyboard, Linking, Platform, ScrollView, View, useWindowDimensions } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { FlowPage } from './Flow';
import { Btn, CircleBtn, Choice, Field, Ico, Press, Txt, haptic, type IcoName } from './kit';
import { R, TONE, shadowCard, useLook } from './look';
import { addDays, dayShort, todayKey } from './mock';
import { nav } from './nav';

const one = (v: unknown) => (Array.isArray(v) ? (v[0] as string) : (v as string | undefined));

/* ───────────── pieces ───────────── */

function Card({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const L = useLook();
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: L.card,
        borderRadius: R.card,
        borderCurve: 'continuous',
        boxShadow: shadowCard,
        padding: 20,
        gap: 14,
      }}>
      {children}
    </View>
  );
}

function Label({ children }: { children: string }) {
  return (
    <Txt v="eyebrow" accessibilityRole="header" style={{ paddingHorizontal: 4 }}>
      {children}
    </Txt>
  );
}

function Pill({
  tone,
  text,
  testID,
}: {
  tone: keyof typeof TONE | 'plain';
  text: string;
  testID?: string;
}) {
  const L = useLook();
  // G4-fix2 nit 9: Open is the quiet grey, In progress the orange, Closed the green.
  const c = tone === 'plain' ? { bg: L.fill, ink: L.ink2 } : TONE[tone];
  return (
    <View
      testID={testID}
      accessibilityLabel={text}
      style={{
        height: 28,
        paddingHorizontal: 12,
        borderRadius: R.pill,
        backgroundColor: c.bg,
        justifyContent: 'center',
      }}>
      <Txt v="caption" color={c.ink} style={{ fontSize: 13, lineHeight: 17 }}>
        {text}
      </Txt>
    </View>
  );
}

function Sent({ title, body, testID }: { title: string; body: string; testID: string }) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${title}. ${body}`}
      style={{
        flexDirection: 'row',
        gap: 12,
        alignItems: 'flex-start',
        backgroundColor: TONE.ok.bg,
        borderRadius: R.card,
        borderCurve: 'continuous',
        padding: 16,
      }}>
      <Ico name="checkmark-circle" size={22} color={TONE.ok.ink} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="headline" color={TONE.ok.ink}>
          {title}
        </Txt>
        <Txt v="sub" color={TONE.ok.ink}>
          {body}
        </Txt>
      </View>
    </View>
  );
}

function FieldError({ text, id }: { text: string; id: string }) {
  const L = useLook();
  return (
    <View
      testID={id}
      accessible
      accessibilityLabel={text}
      style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start', paddingHorizontal: 4 }}>
      <Ico name="alert-circle" size={16} color={L.danger} />
      <Txt v="caption" c="danger" style={{ flex: 1 }}>
        {text}
      </Txt>
    </View>
  );
}

/* ───────────── Maintenance ───────────── */

type Dept = 'electrical' | 'housekeeping' | 'maintenance';
const DEPTS: { key: Dept; text: string }[] = [
  { key: 'electrical', text: 'Electrical' },
  { key: 'housekeeping', text: 'Housekeeping' },
  { key: 'maintenance', text: 'Maintenance' },
];
type Status = 'open' | 'in progress' | 'closed';
const STATUS_UI: Record<Status, { text: string; tone: keyof typeof TONE | 'plain' }> = {
  open: { text: 'Open', tone: 'plain' },
  'in progress': { text: 'In progress', tone: 'wait' },
  closed: { text: 'Closed', tone: 'ok' },
};
type Req = { id: number; dept: Dept; place: string; detail: string; status: Status; on: string };

type MaintState = { checkedIn: boolean; reqs: Req[]; sent: boolean };
const seed = (): Req[] => {
  const t = todayKey();
  return [
    {
      id: 2,
      dept: 'electrical',
      place: 'Room 204',
      detail: 'The ceiling fan is slow and makes a noise.',
      status: 'in progress',
      on: dayShort(addDays(t, -2)),
    },
    {
      id: 1,
      dept: 'housekeeping',
      place: 'Room 204',
      detail: 'Please change the bedsheet and refill the water jug.',
      status: 'closed',
      on: dayShort(addDays(t, -6)),
    },
  ];
};
const useMaint = create<MaintState>(() => ({ checkedIn: true, reqs: seed(), sent: false }));

function useMaintParams() {
  const params = useLocalSearchParams();
  const key = JSON.stringify(params);
  useEffect(() => {
    if (one(params.checkedin) === undefined && one(params.reqs) === undefined) return;
    useMaint.setState({
      checkedIn: one(params.checkedin) !== '0',
      reqs: one(params.reqs) === '0' ? [] : seed(),
      sent: false,
    });
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

function RequestRow({ r }: { r: Req }) {
  const s = STATUS_UI[r.status];
  return (
    <Card testID={`Maintenance request ${r.id}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt v="headline">{r.place}</Txt>
          <Txt v="caption">
            {DEPTS.find((d) => d.key === r.dept)?.text} · {r.on}
          </Txt>
        </View>
        <Pill tone={s.tone} text={s.text} testID={`Maintenance status ${r.id}`} />
      </View>
      <Txt v="sub">{r.detail}</Txt>
    </Card>
  );
}

const Scroller: typeof ScrollView =
  Platform.OS === 'android'
    ? (KeyboardAwareScrollView as unknown as typeof ScrollView)
    : ScrollView;

export function MaintenancePage() {
  useMaintParams();
  const L = useLook();
  const { checkedIn, reqs, sent } = useMaint();
  return (
    <FlowPage title="Maintenance" testID="Maintenance page">
      <View style={{ gap: 24 }}>
        {sent ? (
          <Sent
            testID="Maintenance sent"
            title="Request sent"
            body="The team has it. We also sent you a copy by email or WhatsApp."
          />
        ) : null}
        <Btn
          text="New request"
          icon="add"
          fix={checkedIn ? null : 'Check in to send a request'}
          onPress={() => nav.push('/design-lab/v4/maintenance-sheet')}
        />
        {!checkedIn ? (
          <View testID="Maintenance blocked" style={{ flexDirection: 'row', gap: 8 }}>
            <Ico name="lock-closed-outline" size={18} color={L.ink2} />
            <Txt v="caption" style={{ flex: 1 }}>
              You are not checked in yet. Check in at the Research Centre office, then send your
              request here.
            </Txt>
          </View>
        ) : null}
        <View style={{ gap: 10 }}>
          <Label>My requests</Label>
          {reqs.length === 0 ? (
            <Card testID="Maintenance empty">
              <Txt v="headline">No requests yet</Txt>
              <Txt v="sub">When you send a request, you can follow it here.</Txt>
            </Card>
          ) : (
            reqs.map((r) => <RequestRow key={r.id} r={r} />)
          )}
        </View>
      </View>
    </FlowPage>
  );
}

/** The request form: a short task, so a sheet. All three answers are needed (the app asks; the backend needs a known department). */
export function MaintenanceSheet() {
  // G3-nits 9: same Android form-sheet width fix as the password sheet.
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [dept, setDept] = useState<Dept | null>(null);
  const [place, setPlace] = useState('');
  const [detail, setDetail] = useState('');
  const [errs, setErrs] = useState<{ dept?: string; place?: string; detail?: string }>({});
  const send = () => {
    const e: typeof errs = {};
    if (!dept) e.dept = 'Choose a department.';
    if (!place.trim()) e.place = 'Say where the work is needed.';
    if (!detail.trim()) e.detail = 'Describe the work that is needed.';
    setErrs(e);
    if (e.dept || e.place || e.detail) {
      haptic.warn();
      return;
    }
    haptic.success();
    Keyboard.dismiss();
    const s = useMaint.getState();
    const id = Math.max(0, ...s.reqs.map((r) => r.id)) + 1;
    useMaint.setState({
      sent: true,
      reqs: [
        {
          id,
          dept: dept as Dept,
          place: place.trim(),
          detail: detail.trim(),
          status: 'open',
          on: dayShort(todayKey()),
        },
        ...s.reqs,
      ],
    });
    nav.back();
  };
  return (
    <View
      testID="Maintenance sheet"
      collapsable={false}
      style={[{ flex: 1 }, Platform.OS === 'android' ? { width: win.width } : null]}>
      <View
        collapsable={false}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 20,
          paddingTop: 24,
          paddingBottom: 12,
        }}>
        <CircleBtn icon="close" label="Close" size={40} onPress={() => nav.back()} />
        <Txt
          v="headline"
          accessibilityRole="header"
          numberOfLines={1}
          style={{ flex: 1, fontSize: 19, lineHeight: 24 }}>
          New request
        </Txt>
      </View>
      {/* Android: the sheet is not resized for the keyboard, so the keyboard-aware scroller keeps
          the focused field and Send request above the keys (the Support page does the same).
          iOS keeps the native scroller and its automatic keyboard inset. */}
      <Scroller
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        {...(Platform.OS === 'android' ? { bottomOffset: 24 } : null)}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 8,
          paddingBottom: insets.bottom + 24,
          gap: 16,
        }}>
        <View style={{ gap: 6 }}>
          <Choice
            label="Department"
            options={DEPTS}
            wrap
            value={dept}
            onChange={(k) => {
              setDept(k);
              setErrs((x) => ({ ...x, dept: undefined }));
            }}
          />
          {errs.dept ? <FieldError text={errs.dept} id="Department error" /> : null}
        </View>
        <Field
          label="Place of work"
          value={place}
          onChangeText={(t) => {
            setPlace(t);
            setErrs((x) => ({ ...x, place: undefined }));
          }}
          placeholder="For example, Room 204"
          error={errs.place}
        />
        <Field
          label="Describe the work"
          value={detail}
          onChangeText={(t) => {
            setDetail(t);
            setErrs((x) => ({ ...x, detail: undefined }));
          }}
          placeholder="What needs to be done"
          multiline
          error={errs.detail}
        />
        <Btn text="Send request" onPress={send} />
      </Scroller>
    </View>
  );
}

/* ───────────── Support ───────────── */

type Topic = 'booking' | 'payment' | 'wifi' | 'other';
const TOPICS: { key: Topic; text: string; icon: IcoName }[] = [
  { key: 'booking', text: 'Booking', icon: 'calendar-outline' },
  { key: 'payment', text: 'Payment', icon: 'card-outline' },
  { key: 'wifi', text: 'WiFi', icon: 'wifi-outline' },
  { key: 'other', text: 'Something else', icon: 'help-circle-outline' },
];
const MIN_ISSUE = 10;

export function SupportPage() {
  const L = useLook();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [issue, setIssue] = useState('');
  const [errs, setErrs] = useState<{ topic?: string; issue?: string }>({});
  const [sent, setSent] = useState<Topic | null>(null);
  const send = () => {
    const e: typeof errs = {};
    if (!topic) e.topic = 'Choose what it is about.';
    if (!issue.trim()) e.issue = 'Describe the issue so staff can help.';
    else if (issue.trim().length < MIN_ISSUE)
      e.issue = `Please add more detail (at least ${MIN_ISSUE} characters).`;
    setErrs(e);
    if (e.topic || e.issue) {
      haptic.warn();
      return;
    }
    haptic.success();
    Keyboard.dismiss();
    setSent(topic);
  };
  return (
    <FlowPage title="Support" testID="Support page">
      <View style={{ gap: 24 }}>
        {sent ? (
          <>
            <Sent
              testID="Support sent"
              title="Request sent"
              body={`We have recorded your request about ${TOPICS.find((t) => t.key === sent)?.text}. For something urgent, call the Research Centre office.`}
            />
            <Btn
              text="Contact the office"
              tone="quiet"
              onPress={() => nav.push('/design-lab/v4/contact')}
            />
            <Btn
              text="Send another request"
              tone="quiet"
              onPress={() => {
                setSent(null);
                setTopic(null);
                setIssue('');
              }}
            />
          </>
        ) : (
          <>
            <View style={{ gap: 10 }}>
              <Label>What is it about?</Label>
              <View
                testID="Support topics"
                style={{
                  backgroundColor: L.card,
                  borderRadius: R.card,
                  borderCurve: 'continuous',
                  boxShadow: shadowCard,
                  overflow: 'hidden',
                }}>
                {TOPICS.map((t, i) => (
                  <Press
                    key={t.key}
                    label={t.text}
                    role="radio"
                    selected={topic === t.key}
                    scaleTo={0.99}
                    onPress={() => {
                      haptic.light();
                      setTopic(t.key);
                      setErrs((x) => ({ ...x, topic: undefined }));
                    }}
                    style={{
                      minHeight: 56,
                      paddingHorizontal: 20,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 14,
                      borderTopWidth: i ? 1 : 0,
                      borderTopColor: L.hair,
                    }}>
                    <Ico name={t.icon} size={22} color={L.ink2} />
                    <Txt v="body" style={{ flex: 1 }}>
                      {t.text}
                    </Txt>
                    {topic === t.key ? (
                      <Ico name="checkmark-circle" size={22} color={L.accent} />
                    ) : null}
                  </Press>
                ))}
              </View>
              {errs.topic ? <FieldError text={errs.topic} id="Support topic error" /> : null}
            </View>
            <Field
              label="Describe the issue"
              value={issue}
              onChangeText={(t) => {
                setIssue(t);
                setErrs((x) => ({ ...x, issue: undefined }));
              }}
              placeholder="Tell us what went wrong"
              multiline
              error={errs.issue}
              hint="This is not a live chat. Staff read these as they can."
            />
            <Btn text="Send request" onPress={send} />
          </>
        )}
      </View>
    </FlowPage>
  );
}

/* ───────────── Contact ───────────── */

// Fake numbers and address. The real page lists named staff per department.
const OFFICE = { phone: '+91 90000 00000', tel: '+919000000000', email: 'office@example.org' };
const DEPT_CONTACTS: { name: string; phone: string; tel: string }[] = [
  { name: 'Food', phone: '+91 90000 00001', tel: '+919000000001' },
  { name: 'Travel', phone: '+91 90000 00002', tel: '+919000000002' },
  { name: 'Events and programs', phone: '+91 90000 00003', tel: '+919000000003' },
  { name: 'Maintenance', phone: '+91 90000 00004', tel: '+919000000004' },
  { name: 'Smilestones', phone: '+91 90000 00005', tel: '+919000000005' },
];

/** Hands the link to the system (dialer, WhatsApp, mail). A phone with no handler does nothing. */
function launch(url: string) {
  Linking.openURL(url).catch(() => {});
}

function ContactRow({
  icon,
  label,
  value,
  onPress,
  first,
}: {
  icon: IcoName;
  label: string;
  value: string;
  onPress: () => void;
  first?: boolean;
}) {
  const L = useLook();
  return (
    <Press
      label={label}
      value={value}
      role="link"
      scaleTo={0.99}
      onPress={onPress}
      style={{
        minHeight: 56,
        paddingHorizontal: 20,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: L.hair,
      }}>
      <Ico name={icon} size={22} color={L.ink2} />
      <View style={{ flex: 1 }}>
        <Txt v="body">{label}</Txt>
        <Txt v="caption">{value}</Txt>
      </View>
      <Ico name="chevron-forward" size={18} color={L.ink3} />
    </Press>
  );
}

export function ContactPage() {
  const L = useLook();
  const group = {
    backgroundColor: L.card,
    borderRadius: R.card,
    borderCurve: 'continuous' as const,
    boxShadow: shadowCard,
    overflow: 'hidden' as const,
  };
  return (
    <FlowPage title="Contact" testID="Contact page">
      <View style={{ gap: 24 }}>
        <View style={{ gap: 10 }}>
          <Label>Research Centre office</Label>
          <View testID="Contact office" style={group}>
            <ContactRow
              first
              icon="call-outline"
              label="Call the office"
              value={OFFICE.phone}
              onPress={() => launch(`tel:${OFFICE.tel}`)}
            />
            <ContactRow
              icon="logo-whatsapp"
              label="WhatsApp the office"
              value={OFFICE.phone}
              onPress={() => launch(`https://wa.me/${OFFICE.tel.replace('+', '')}`)}
            />
            <ContactRow
              icon="mail-outline"
              label="Email the office"
              value={OFFICE.email}
              onPress={() => launch(`mailto:${OFFICE.email}`)}
            />
          </View>
          <Txt v="caption" style={{ paddingHorizontal: 4 }}>
            Call between 9:30 AM and 5:30 PM. The office also answers room, Adhyayan, payment and
            WiFi questions.
          </Txt>
        </View>
        <View style={{ gap: 10 }}>
          <Label>Departments</Label>
          <View testID="Contact departments" style={group}>
            {DEPT_CONTACTS.map((d, i) => (
              <ContactRow
                key={d.name}
                first={i === 0}
                icon="call-outline"
                label={`Call ${d.name}`}
                value={d.phone}
                onPress={() => launch(`tel:${d.tel}`)}
              />
            ))}
          </View>
        </View>
      </View>
    </FlowPage>
  );
}
