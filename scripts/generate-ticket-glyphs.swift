import CoreGraphics
import CoreText
import Foundation

// Run from the repository root. The resulting outline data lets the browser
// print the ticket without relying on fonts installed on the print machine.
let fontsDirectory = URL(fileURLWithPath: "src/assets/ticket-fonts", isDirectory: true)
let outputURL = URL(fileURLWithPath: "src/lib/ticketGlyphs.ts")

func loadFont(_ fileName: String) -> CTFont {
    let url = fontsDirectory.appendingPathComponent(fileName)
    guard let descriptors = CTFontManagerCreateFontDescriptorsFromURL(url as CFURL) as? [CTFontDescriptor],
          let descriptor = descriptors.first else { fatalError("Cannot load \(fileName)") }
    return CTFontCreateWithFontDescriptor(descriptor, 1000, nil)
}

func fmt(_ number: CGFloat) -> String { String(format: "%.2f", Double(number)) }

func svgPath(_ path: CGPath) -> String {
    var commands: [String] = []
    path.applyWithBlock { pointer in
        let element = pointer.pointee
        switch element.type {
        case .moveToPoint:
            commands.append("M\(fmt(element.points[0].x)) \(fmt(element.points[0].y))")
        case .addLineToPoint:
            commands.append("L\(fmt(element.points[0].x)) \(fmt(element.points[0].y))")
        case .addQuadCurveToPoint:
            commands.append("Q\(fmt(element.points[0].x)) \(fmt(element.points[0].y)) \(fmt(element.points[1].x)) \(fmt(element.points[1].y))")
        case .addCurveToPoint:
            commands.append("C\(fmt(element.points[0].x)) \(fmt(element.points[0].y)) \(fmt(element.points[1].x)) \(fmt(element.points[1].y)) \(fmt(element.points[2].x)) \(fmt(element.points[2].y))")
        case .closeSubpath:
            commands.append("Z")
        @unknown default:
            break
        }
    }
    return commands.joined(separator: " ")
}

func glyph(_ character: Character, font: CTFont) -> (path: String, advance: CGFloat) {
    var code = UniChar(character.asciiValue!)
    var glyph = CGGlyph()
    guard CTFontGetGlyphsForCharacters(font, &code, &glyph, 1),
          let path = CTFontCreatePathForGlyph(font, glyph, nil) else {
        fatalError("Missing glyph \(character)")
    }
    var advance = CGSize.zero
    CTFontGetAdvancesForGlyphs(font, .horizontal, &glyph, &advance, 1)
    return (svgPath(path), advance.width)
}

let numberFont = loadFont("AlfaSlabOne-Regular.ttf")
let titleFont = loadFont("LibreBaskerville-Bold.ttf")
let numberGlyphs = (0...9).map { glyph(Character(String($0)), font: numberFont) }
let titleCharacters = Array(Set("YEAR END PARTY 2026".filter { $0 != " " })).sorted()
let titleGlyphs = titleCharacters.map { ($0, glyph($0, font: titleFont)) }

func jsString(_ value: String) -> String {
    String(data: try! JSONSerialization.data(withJSONObject: [value], options: [.fragmentsAllowed]), encoding: .utf8)!
        .dropFirst().dropLast().description
}

let numberEntries = numberGlyphs.map { "  { path: \(jsString($0.path)), advance: \(fmt($0.advance)) }," }.joined(separator: "\n")
let titleEntries = titleGlyphs.map { "  \(jsString(String($0.0))): { path: \(jsString($0.1.path)), advance: \(fmt($0.1.advance)) }," }.joined(separator: "\n")
let source = """
// Generated from OFL-licensed Alfa Slab One and Libre Baskerville Bold.
// See src/assets/ticket-fonts/*-OFL.txt and scripts/generate-ticket-glyphs.swift.
export const numberGlyphs = [
\(numberEntries)
] as const;

export const titleGlyphs: Record<string, { path: string; advance: number }> = {
\(titleEntries)
};
"""
try source.write(to: outputURL, atomically: true, encoding: .utf8)
print("Generated \(outputURL.path)")
