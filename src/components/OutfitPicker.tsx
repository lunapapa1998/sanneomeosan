"use client";

import { OUTFIT_COLORS, type OutfitId } from "@/lib/profile";

/** 옷 색 고르기. 입장 화면과 메뉴에서 함께 쓴다. */
export function OutfitPicker({ value, onChange, name }: { value: OutfitId; onChange: (id: OutfitId) => void; name: string }) {
  return (
    <fieldset className="outfit">
      <legend>옷 색</legend>
      <div className="outfit-row">
        {OUTFIT_COLORS.map((c) => (
          <label key={c.id} className="outfit-swatch" title={c.name}>
            <input type="radio" name={name} value={c.id} checked={value === c.id} onChange={() => onChange(c.id)} />
            <span style={{ background: c.hex }} aria-hidden="true" />
            <span className="visually-hidden">{c.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
