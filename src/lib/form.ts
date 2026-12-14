"use client";
import { startTransition, type FormEvent } from "react";

/**
 * Envia o formulário para uma server action sem que o React limpe os campos.
 * Com `<form action={...}>`, o React 19 reseta o formulário ao fim de toda ação,
 * inclusive quando ela devolve erro: o usuário perderia o que digitou.
 * O botão clicado (ex.: name="intent") vai junto no FormData.
 */
export function submitKeepingValues(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    startTransition(() => action(fd));
  };
}
