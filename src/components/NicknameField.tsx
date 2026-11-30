"use client";

import { useId } from "react";
import { acceptNickname, NICKNAME_MAX, nicknameLength } from "@/lib/profile";

/**
 * 여행자 이름 입력(17차). 첫 화면과 나의 여행자가 함께 쓴다.
 * 8자까지 받고, 입력창 오른쪽 아래에 글자 수(예: 5/8)를 보여 준다.
 * 예전 판에서 9~10자로 저장된 이름은 지우거나 자르지 않고 그대로 보여 주고, 줄여 달라고만 안내한다.
 */
export function NicknameField({
  label,
  hint,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  /** 입력창 위에 보이는 설명. 없으면 label 이 그 자리에 온다. */
  hint?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}) {
  const countId = useId();
  const count = nicknameLength(value);
  const over = count > NICKNAME_MAX;
  return (
    <label className="field nickname-field">
      <span>{hint ?? label}</span>
      <input
        type="text"
        aria-label={label}
        aria-describedby={countId}
        aria-invalid={over || undefined}
        placeholder={placeholder}
        value={value}
        // 예전의 긴 이름이 들어 있을 때는 입력창이 글자를 막지 않게 하고(지우기는 되게), 늘리는 것은 acceptNickname 이 막는다.
        maxLength={over ? undefined : NICKNAME_MAX}
        autoComplete="off"
        onChange={(e) => onChange(acceptNickname(e.target.value, value))}
      />
      <small id={countId} className={over ? "nickname-count is-over" : "nickname-count"}>
        {over ? `${NICKNAME_MAX}자까지 적을 수 있어요. 이름을 줄여 주세요. ` : ""}
        <span aria-label={`${count}자, 최대 ${NICKNAME_MAX}자`}>
          {count}/{NICKNAME_MAX}
        </span>
      </small>
    </label>
  );
}
