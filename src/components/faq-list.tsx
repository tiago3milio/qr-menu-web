"use client";

import { useState } from "react";

const items = [
  {
    q: "O cliente tem de criar conta?",
    a: "Não. Abre o código da mesa, vê a ementa e envia o pedido.",
  },
  {
    q: "A cozinha vê o pedido logo?",
    a: "Sim. Mal a mesa envia, o pedido entra no ecrã da cozinha.",
  },
  {
    q: "Posso deixar de pagar?",
    a: "Sim. Cancelas na tua área e o estabelecimento fica ativo até ao fim do mês já pago.",
  },
];

export function FaqList() {
  const [open, setOpen] = useState(0);

  return (
    <div className="divide-y divide-current/15 border-y border-current/15">
      {items.map((item, index) => (
        <button
          key={item.q}
          type="button"
          className="block w-full py-4 text-left"
          aria-expanded={open === index}
          onClick={() => setOpen(index)}
        >
          <span className="display text-2xl">{item.q}</span>
          {open === index ? <span className="mt-2 block max-w-xl text-sm opacity-80">{item.a}</span> : null}
        </button>
      ))}
    </div>
  );
}
