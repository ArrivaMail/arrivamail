import { DynamicModule, Global, Module, Provider } from "@nestjs/common";
import { ArrivaMail } from "arrivamail";
import { ARRIVAMAIL_CLIENT, ARRIVAMAIL_OPTIONS } from "./arrivamail.constants.js";
import type {
  ArrivaMailModuleAsyncOptions,
  ArrivaMailModuleOptions,
  ArrivaMailOptionsFactory,
} from "./arrivamail.interfaces.js";
import { ArrivaMailService } from "./arrivamail.service.js";

const clientProvider: Provider = {
  provide: ARRIVAMAIL_CLIENT,
  useFactory: (opts: ArrivaMailModuleOptions) => new ArrivaMail(opts),
  inject: [ARRIVAMAIL_OPTIONS],
};

/**
 * ArrivaMail for NestJS.
 *
 * ```ts
 * @Module({ imports: [ArrivaMailModule.forRoot({ apiKey: process.env.ARRIVAMAIL_API_KEY })] })
 * export class AppModule {}
 * ```
 *
 * Inject `ArrivaMailService` for the golden path, or
 * `@Inject(ARRIVAMAIL_CLIENT)` for the full base client.
 */
@Global()
@Module({})
export class ArrivaMailModule {
  static forRoot(options: ArrivaMailModuleOptions): DynamicModule {
    return {
      module: ArrivaMailModule,
      providers: [
        { provide: ARRIVAMAIL_OPTIONS, useValue: options },
        clientProvider,
        ArrivaMailService,
      ],
      exports: [ArrivaMailService, ARRIVAMAIL_CLIENT],
    };
  }

  static forRootAsync(options: ArrivaMailModuleAsyncOptions): DynamicModule {
    return {
      module: ArrivaMailModule,
      imports: options.imports ?? [],
      providers: [
        ...ArrivaMailModule.asyncOptionsProviders(options),
        clientProvider,
        ArrivaMailService,
      ],
      exports: [ArrivaMailService, ARRIVAMAIL_CLIENT],
    };
  }

  private static asyncOptionsProviders(options: ArrivaMailModuleAsyncOptions): Provider[] {
    if (options.useFactory) {
      return [
        {
          provide: ARRIVAMAIL_OPTIONS,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
      ];
    }
    if (options.useClass) {
      return [
        { provide: options.useClass, useClass: options.useClass },
        {
          provide: ARRIVAMAIL_OPTIONS,
          useFactory: (factory: ArrivaMailOptionsFactory) => factory.createArrivaMailOptions(),
          inject: [options.useClass],
        },
      ];
    }
    throw new Error("ArrivaMailModule.forRootAsync requires useFactory or useClass.");
  }
}
