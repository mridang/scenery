/**
 * @packageDocumentation
 *
 * The `/img` controller: it takes the image service's dependencies from its
 * caller, so the route supplies the app's runtime pieces and a test supplies
 * real stand-ins for them.
 */

import { ImageService } from '@/domain/images/server';

/** What the controller hands to the image service: access rules, cache, binding and hook. */
export type ImageControllerDeps = ConstructorParameters<typeof ImageService>[0];

/** Answers `/img` requests with the dependencies it was built with. */
export class ImageController {
  /**
   * @param deps - The access rules, edge cache, Images binding and after-response hook.
   */
  public constructor(private readonly deps: ImageControllerDeps) {}

  /** Serve the picture the request names, as the image service answers it. */
  public async handle(request: Request): Promise<Response> {
    return new ImageService(this.deps).serve(request);
  }
}
