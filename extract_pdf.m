#import <Foundation/Foundation.h>
#import <PDFKit/PDFKit.h>

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 2) return 2;

        NSString *path = [NSString stringWithUTF8String:argv[1]];
        PDFDocument *document = [[PDFDocument alloc] initWithURL:[NSURL fileURLWithPath:path]];
        if (!document || document.pageCount > 100) return 3;

        NSMutableArray<NSString *> *pages = [NSMutableArray array];
        for (NSUInteger index = 0; index < document.pageCount; index++) {
            NSString *text = [[document pageAtIndex:index] string];
            if (text.length) [pages addObject:text];
        }
        printf("%s\n", [[pages componentsJoinedByString:@"\n\n"] UTF8String]);
    }
    return 0;
}
