import AppKit
import Foundation

let url = URL(fileURLWithPath: "public/ticket-blank.png")
guard let bitmap = NSBitmapImageRep(data: try Data(contentsOf: url)),
      let pixels = bitmap.bitmapData,
      bitmap.samplesPerPixel == 4,
      bitmap.bitsPerSample == 8 else {
    fatalError("Ticket artwork must be 8-bit RGBA PNG")
}

var changed = 0
for y in 0..<bitmap.pixelsHigh {
    for x in 0..<bitmap.pixelsWide {
        // These bands contain the outer border, inner dashes and perforation.
        let borderBand = y < 120 || y > 700 || x < 160 || x > 1760
            || (x > 1195 && x < 1240)
        if !borderBand { continue }
        let pixel = pixels.advanced(by: y * bitmap.bytesPerRow + x * 4)
        let red = Int(pixel[0]), green = Int(pixel[1]), blue = Int(pixel[2])
        if pixel[3] < 230 || !(150..<230).contains(red) || !(105..<190).contains(green)
            || !(40..<130).contains(blue) || red - green < 25 || green - blue < 35 {
            continue
        }
        pixel[0] = 0xC5
        pixel[1] = 0xA0
        pixel[2] = 0x49
        changed += 1
    }
}
guard let png = bitmap.representation(using: .png, properties: [:]) else {
    fatalError("Could not encode ticket artwork")
}
try png.write(to: url)
print("Normalized \(changed) border pixels to #C5A049")
