"use client";

import type { ComponentProps } from "react";

/** A submit button that asks first; cancelling stops the form from submitting. */
export default function ConfirmSubmitButton({ message, onClick, ...props }: ComponentProps<"button"> & { message: string }) {
  return (
    <button
      type="submit"
      {...props}
      onClick={(event) => {
        if (!window.confirm(message)) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    />
  );
}
