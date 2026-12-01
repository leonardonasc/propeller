import type { ProjectLabel } from "../../../../src/schemas/project-labels"

export function getReadableTextColor(hexColor: string) {
    const channels = hexColor.slice(1).match(/.{2}/g)
    if (!channels || channels.length !== 3) return "#111827"

    const [redChannel, greenChannel, blueChannel] = channels
    if (!redChannel || !greenChannel || !blueChannel) return "#111827"
    const toLinearChannel = (channel: string) => {
        const value = Number.parseInt(channel, 16) / 255
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    }
    const red = toLinearChannel(redChannel)
    const green = toLinearChannel(greenChannel)
    const blue = toLinearChannel(blueChannel)
    const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue
    const blackContrast = (luminance + 0.05) / 0.05
    const whiteContrast = 1.05 / (luminance + 0.05)

    return blackContrast >= whiteContrast ? "#111827" : "#FFFFFF"
}

export default function ProjectLabelBadge({
    label,
    colorOnly = false,
}: {
    label: ProjectLabel
    colorOnly?: boolean
}) {
    if (colorOnly) {
        return (
            <span
                role="img"
                aria-label={label.name}
                title={label.name}
                className="h-1 w-5 shrink-0 rounded-full"
                style={{ backgroundColor: label.color }}
            />
        )
    }

    return (
        <span
            title={label.name}
            className="inline-flex max-w-full items-center truncate rounded px-2 py-0.5 text-[10px] leading-4 font-semibold"
            style={{
                backgroundColor: label.color,
                color: label.textColor ?? getReadableTextColor(label.color),
            }}
        >
            {label.name}
        </span>
    )
}
