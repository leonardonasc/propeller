"use client";

import { useEffect, useState } from 'react';
import { Circle, type LucideIcon, type LucideProps } from 'lucide-react';
import {
  getProjectColumnIcon,
  isLegacyProjectColumnIcon,
} from '../utils/project-column-options';

interface ProjectColumnIconProps extends LucideProps {
  iconId?: string | null;
}

export function ProjectColumnIcon({ iconId, ...props }: ProjectColumnIconProps) {
  const [Icon, setIcon] = useState<LucideIcon | null>(() =>
    iconId ? getProjectColumnIcon(iconId) : null,
  );

  useEffect(() => {
    if (!iconId) {
      setIcon(null);
      return;
    }

    setIcon(getProjectColumnIcon(iconId));
    if (isLegacyProjectColumnIcon(iconId)) return;

    let isCurrent = true;
    void import('../utils/project-column-icon-registry')
      .then(({ getProjectColumnIconById }) => {
        if (isCurrent) setIcon(getProjectColumnIconById(iconId) ?? Circle);
      })
      .catch(() => {
        if (isCurrent) setIcon(Circle);
      });

    return () => {
      isCurrent = false;
    };
  }, [iconId]);

  return Icon ? <Icon {...props} /> : null;
}
