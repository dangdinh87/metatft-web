/**
 * A filter trigger that is filtering: the owner could not tell which filters were on (24/12/2026: "khi filter nào đang
 * chọn cần cho user biết, highlight lên"). DESIGN.md's own selected state, no new style: the L4 control fill
 * (`--bg-control`, "active pills"; Roll Academy's pressed tiles) and the amber of an active choice on the value. No
 * coloured ring (DESIGN.md: "no colored ring"), no brass (brass is the logo and the primary button only).
 */
export const FILTER_ACTIVE_TRIGGER = 'bg-[#262A34] text-[#F5A623] hover:bg-[#2B303C]';
/** Its open state: the panel is up and the filter is on */
export const FILTER_ACTIVE_TRIGGER_OPEN = 'bg-[#2B303C] text-[#F5A623]';
