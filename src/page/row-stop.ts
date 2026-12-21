// One Tab stop for a table's row buttons: Up, Down, Home and End move between them (UI SDK's roving focus, A4)
import { createRovingFocus, definePrimitive } from "@ui-sdk/core";

export const rowStop = definePrimitive({
  name: "gu-row-stop",
  options: {},
  state: () => ({ focused: null as string | null }),
  api: (context) => ({ roving: createRovingFocus(context, { slot: "row", key: "focused" }) }),
  slots: (slot) => ({
    row: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({ tabindex: part.api.roving.tabIndex(state, part) }),
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.roving.keydown(event, el);
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
});
