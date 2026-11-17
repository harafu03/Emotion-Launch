import { SafetyModule } from './safety/safety.module.js';
import { SubscriptionsModule } from './subscriptions/subscriptions.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { BoardsModule } from './boards/boards.module.js';
import { UsersModule } from './users/users.module.js';
import { EmotionsModule } from './emotions/emotions.module.js';
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.get<string>('DB_HOST'),
        port: Number(config.get('DB_PORT', 3306)),
        username: config.get<string>('DB_USERNAME'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_DATABASE'),
        autoLoadEntities: true,
        // Schema changes are managed only through reviewed migrations.
        synchronize: false,
      }),
    }),

    SafetyModule,
    SubscriptionsModule,
    BoardsModule,
    UsersModule,
    EmotionsModule,
  ],
})
export class AppModule {}
