#import <AppKit/AppKit.h>
#import <Foundation/Foundation.h>
#import <PDFKit/PDFKit.h>
#import <Vision/Vision.h>

static NSString *RecognizeText(CGImageRef image) {
    if (!image) return @"";
    VNRecognizeTextRequest *request = [[VNRecognizeTextRequest alloc] init];
    request.recognitionLevel = VNRequestTextRecognitionLevelAccurate;
    request.usesLanguageCorrection = YES;
    VNImageRequestHandler *handler = [[VNImageRequestHandler alloc] initWithCGImage:image options:@{}];
    NSError *error = nil;
    if (![handler performRequests:@[request] error:&error]) return @"";
    NSMutableArray<NSString *> *lines = [NSMutableArray array];
    for (VNRecognizedTextObservation *observation in request.results) {
        VNRecognizedText *candidate = [[observation topCandidates:1] firstObject];
        if (candidate.string.length) [lines addObject:candidate.string];
    }
    return [lines componentsJoinedByString:@"\n"];
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 2) return 2;
        NSString *path = [NSString stringWithUTF8String:argv[1]];
        NSURL *url = [NSURL fileURLWithPath:path];
        NSString *extension = path.pathExtension.lowercaseString;
        NSMutableArray<NSString *> *pages = [NSMutableArray array];

        if ([extension isEqualToString:@"pdf"]) {
            PDFDocument *document = [[PDFDocument alloc] initWithURL:url];
            if (!document || document.pageCount == 0 || document.pageCount > 30) return 3;
            for (NSUInteger index = 0; index < document.pageCount; index++) {
                PDFPage *page = [document pageAtIndex:index];
                NSString *text = page.string ?: @"";
                if (text.length < 20) {
                    NSImage *thumbnail = [page thumbnailOfSize:NSMakeSize(1600, 2000) forBox:kPDFDisplayBoxMediaBox];
                    CGImageRef image = [thumbnail CGImageForProposedRect:NULL context:nil hints:nil];
                    text = RecognizeText(image);
                }
                if (text.length) [pages addObject:text];
            }
        } else {
            NSImage *image = [[NSImage alloc] initWithContentsOfURL:url];
            CGImageRef cgImage = [image CGImageForProposedRect:NULL context:nil hints:nil];
            NSString *text = RecognizeText(cgImage);
            if (text.length) [pages addObject:text];
        }

        NSString *output = [pages componentsJoinedByString:@"\n\n"];
        if (!output.length) return 4;
        printf("%s\n", output.UTF8String);
    }
    return 0;
}
