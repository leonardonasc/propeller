"use client";

import { useState } from "react";

/* External user-selected URLs cannot be restricted to a fixed Next image host. */
/* eslint-disable @next/next/no-img-element */
export function UserAvatar({
  name,
  image,
  className,
}: {
  name: string;
  image?: string | null;
  className: string;
}) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "U";

  return (
    <div
      role="img"
      aria-label={`Foto de ${name}`}
      className={`grid shrink-0 place-items-center overflow-hidden bg-primary/10 font-semibold text-primary ${className}`}
    >
      {image && failedImage !== image ? (
        <img
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailedImage(image)}
          className="size-full object-cover"
        />
      ) : (
        initials
      )}
    </div>
  );
}
