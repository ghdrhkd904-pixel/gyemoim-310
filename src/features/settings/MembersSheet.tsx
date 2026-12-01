import { ChevronRight, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar, Badge } from "../../components/ui/basics";
import { Button } from "../../components/ui/button";
import { Chip, Field, TextInput } from "../../components/ui/form";
import { Sheet } from "../../components/ui/sheet";
import { statusAt } from "../../domain/members";
import { nowYM } from "../../domain/month";
import { addMember, setMemberStatus, updateMember } from "../../domain/rules";
import type { Member, MemberStatus } from "../../domain/types";
import { monthLabel } from "../../lib/format";
import { useData, useStore } from "../../store/AppStore";

const STATUS: Record<MemberStatus, string> = { active: "활동", paused: "쉬는 중", left: "탈퇴" };

export function MembersSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const data = useData();
  const { update, toast } = useStore();
  const [editing, setEditing] = useState<Member | null>(null);
  const [newName, setNewName] = useState("");

  return (
    <>
      <Sheet open={open && !editing} onOpenChange={onOpenChange} title="계원 관리" description="별칭을 넣어 두면 카카오뱅크 입금자명·모임 기록에서 자동으로 찾아요.">
        <ul className="pb-2">
          {data.members.map((m) => {
            const st = statusAt(m, nowYM());
            return (
              <li key={m.id}>
                <button onClick={() => setEditing(m)} className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-[14px] px-2 py-2.5 text-left hover:bg-fill">
                  <Avatar id={m.id} name={m.name} size={42} dim={st !== "active"} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[16px] font-semibold">
                      {m.name} {st !== "active" && <Badge className="h-7 text-[13px]">{STATUS[st]}</Badge>}
                    </span>
                    <span className="block truncate text-[13px] text-ink-3">{m.aliases.length ? `별칭: ${m.aliases.join(", ")}` : "별칭 없음"}</span>
                  </span>
                  <ChevronRight className="text-ink-4" size={20} />
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-2 flex gap-2">
          <TextInput value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="새 계원 이름" />
          <Button
            size="lg"
            variant="soft"
            disabled={!newName.trim()}
            onClick={() => {
              update((d) => addMember(d, newName.trim(), nowYM()), { action: "계원 추가", entity: "members", detail: newName });
              toast(`${newName.trim()} 님을 추가했어요 (${monthLabel(nowYM())} 가입)`);
              setNewName("");
            }}
          >
            <Plus size={18} /> 추가
          </Button>
        </div>
      </Sheet>
      {editing && <MemberEdit member={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function MemberEdit({ member: m, onClose }: { member: Member; onClose: () => void }) {
  const { update, toast } = useStore();
  const [name, setName] = useState(m.name);
  const [aliases, setAliases] = useState(m.aliases.join(", "));
  const [role, setRole] = useState(m.role ?? "");
  const [home, setHome] = useState(m.homeStation ?? "");
  const [account, setAccount] = useState(m.bankAccount ?? "");
  const [join, setJoin] = useState(m.joinMonth);
  const cur = statusAt(m, nowYM());
  const [status, setStatus] = useState<MemberStatus>(cur);
  const [statusFrom, setStatusFrom] = useState(nowYM());
  const [note, setNote] = useState("");
  useEffect(() => setStatus(cur), [cur]);

  return (
    <Sheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={
        <span className="flex items-center gap-3">
          <Avatar id={m.id} name={m.name} size={40} /> {m.name}
        </span>
      }
      footer={
        <Button
          size="xl"
          block
          disabled={!name.trim()}
          onClick={() => {
            update(
              (d) => {
                let x = updateMember(d, m.id, {
                  name: name.trim(),
                  aliases: aliases.split(/[,，\s]+/).map((a) => a.trim()).filter(Boolean),
                  role: (role || null) as Member["role"],
                  homeStation: home.trim() || null,
                  bankAccount: account.trim(),
                  joinMonth: join,
                });
                if (status !== cur) x = setMemberStatus(x, m.id, statusFrom, status, note.trim());
                return x;
              },
              { action: "계원 수정", entity: `member:${m.id}`, detail: name },
            );
            toast("저장했어요");
            onClose();
          }}
        >
          저장
        </Button>
      }
    >
      <div className="flex flex-col gap-4 pb-2">
        <div className="grid grid-cols-2 gap-2">
          <Field label="이름">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="가입한 달">
            <TextInput type="month" value={join} onChange={(e) => setJoin(e.target.value)} />
          </Field>
        </div>
        <Field label="별칭 (쉼표로 구분)" hint="예: 길동, 홍길동, 홍*동 — 입금자명이나 모임 기록에 쓰이는 이름">
          <TextInput value={aliases} onChange={(e) => setAliases(e.target.value)} />
        </Field>
        <div>
          <span className="mb-1.5 block text-[14px] font-semibold text-ink-2">역할</span>
          <div className="flex flex-wrap gap-1.5">
            {["", "회장", "부회장", "총무"].map((r) => (
              <Chip key={r} on={role === r} onClick={() => setRole(r)}>
                {r || "없음"}
              </Chip>
            ))}
          </div>
        </div>
        <Field label="교통비 기본 출발지">
          <TextInput value={home} onChange={(e) => setHome(e.target.value)} placeholder="예: 대전역" />
        </Field>
        <Field label="정산 받을 계좌 (선택)" hint="공개용 내보내기에서는 빠져요">
          <TextInput value={account} onChange={(e) => setAccount(e.target.value)} placeholder="은행 계좌번호" />
        </Field>
        <div className="rounded-[16px] bg-fill p-4">
          <span className="mb-2 block text-[14px] font-semibold text-ink-2">활동 상태 (지금: {STATUS[cur]})</span>
          <div className="flex gap-1.5">
            {(Object.keys(STATUS) as MemberStatus[]).map((s) => (
              <Chip key={s} on={status === s} onClick={() => setStatus(s)} className={status === s ? "" : "bg-white"}>
                {STATUS[s]}
              </Chip>
            ))}
          </div>
          {status !== cur && (
            <div className="mt-3 flex flex-col gap-2">
              <Field label="언제부터">
                <TextInput type="month" value={statusFrom} onChange={(e) => setStatusFrom(e.target.value)} className="bg-white" />
              </Field>
              <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="메모 (예: 해외 근무로 잠정중단)" className="bg-white" />
              <p className="text-[13px] text-ink-3">쉬는 중·탈퇴 기간에는 회비를 내야 할 돈으로 계산하지 않아요.</p>
            </div>
          )}
          {m.statusHistory.length > 1 && (
            <ul className="mt-3 space-y-0.5 text-[13px] text-ink-3">
              {m.statusHistory.map((h) => (
                <li key={h.from}>
                  · {monthLabel(h.from)}부터 {STATUS[h.status]}
                  {h.note ? ` — ${h.note}` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Sheet>
  );
}
