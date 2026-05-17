export type PageControlMetadata = {
  tagName?: string;
  type?: string;
  id?: string;
  name?: string;
  explicitLabel?: string;
  wrapperLabel?: string;
  groupLabel?: string;
  ariaLabel?: string;
  placeholder?: string;
  text?: string;
  optionTexts?: string[];
};

export function pageControlMetadataFromElements(elements: Element[]): PageControlMetadata[] {
  return elements.map((element) => {
    const control = element as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement;
    const id = "id" in control ? control.id : "";
    const explicitLabel = id
      ? Array.from(document.querySelectorAll("label")).find((label) => label.htmlFor === id)?.textContent ?? ""
      : "";
    const group = element.closest("fieldset, [role=radiogroup], [role=group], [aria-labelledby]");
    const groupLabelId = group?.getAttribute("aria-labelledby");
    const groupLabel = groupLabelId
      ? document.getElementById(groupLabelId)?.textContent ?? ""
      : group?.querySelector("legend")?.textContent ?? "";

    return {
      tagName: element.tagName.toLowerCase(),
      type: "type" in control ? control.type : element.getAttribute("role") ?? "",
      id,
      name: "name" in control ? control.name : element.getAttribute("name") ?? "",
      explicitLabel,
      wrapperLabel: element.closest("label")?.textContent ?? "",
      groupLabel,
      ariaLabel: element.getAttribute("aria-label") ?? "",
      placeholder: element.getAttribute("placeholder") ?? "",
      text: element.textContent ?? "",
      optionTexts: element instanceof HTMLSelectElement
        ? Array.from(element.options).map((option) => option.textContent ?? "")
        : [],
    };
  });
}

export function pageFieldHintsFromControlMetadata(controls: Array<PageControlMetadata | string>, limit = 60) {
  const seen = new Set<string>();
  const hints: string[] = [];

  for (const control of controls) {
    if (typeof control === "string") {
      const hint = normalizeHint(control);
      if (!hint || isTechnicalOrLowSignalHint(hint)) {
        continue;
      }
      const key = hint.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        hints.push(hint);
      }
      continue;
    }
    if (isSkippedControl(control)) {
      continue;
    }

    const primaryValues = [
      control.explicitLabel,
      control.wrapperLabel,
      control.ariaLabel,
      control.placeholder,
      control.groupLabel,
      ...(control.optionTexts ?? []),
      control.text,
    ];
    const hasPrimaryValue = primaryValues.some((value) => Boolean(normalizeHint(value)));
    const values = hasPrimaryValue
      ? primaryValues
      : [control.name, control.id];

    for (const value of values) {
      const hint = normalizeHint(value);
      if (!hint || isTechnicalOrLowSignalHint(hint)) {
        continue;
      }
      const key = hint.toLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      hints.push(hint);
      if (hints.length >= limit) {
        return hints;
      }
    }
  }

  return hints;
}

export function pageFieldHintsFromFrameControlMetadata(
  frameControls: PageControlMetadata[][],
  limit = 60,
) {
  return pageFieldHintsFromControlMetadata(frameControls.flat(), limit);
}

function isSkippedControl(control: PageControlMetadata) {
  if (/^(hidden|submit|button|reset)$/i.test(control.type ?? "") && !control.text && !control.ariaLabel) {
    return true;
  }
  if ((control.tagName ?? "").toLowerCase() === "button" && /^(submit|reset)$/i.test(control.type ?? "")) {
    return true;
  }
  return false;
}

function normalizeHint(value?: string) {
  return value?.replace(/\s+/g, " ").trim();
}

function isTechnicalOrLowSignalHint(value: string) {
  const lower = value.toLowerCase();
  return lower.length < 2
    || lower === "continue"
    || lower === "submit"
    || lower === "next"
    || lower === "back"
    || lower === "cancel"
    || /\bcookie\b/.test(lower)
    || /\brecaptcha\b|\bg-recaptcha\b|\bhcaptcha\b|\bcaptcha\b/.test(lower)
    || /\bcsrf\b/.test(lower)
    || /^checkbox label$/.test(lower);
}
