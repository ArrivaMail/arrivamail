import type { ModuleMetadata } from "@nestjs/common";
import type { ArrivaMailOptions } from "arrivamail";

/** Options for ArrivaMailModule.forRoot — the base client's options. */
export type ArrivaMailModuleOptions = ArrivaMailOptions;

export interface ArrivaMailOptionsFactory {
  createArrivaMailOptions(): Promise<ArrivaMailModuleOptions> | ArrivaMailModuleOptions;
}

export interface ArrivaMailModuleAsyncOptions extends Pick<ModuleMetadata, "imports"> {
  useFactory?: (...args: any[]) => Promise<ArrivaMailModuleOptions> | ArrivaMailModuleOptions;
  useClass?: new (...args: any[]) => ArrivaMailOptionsFactory;
  inject?: any[];
}
